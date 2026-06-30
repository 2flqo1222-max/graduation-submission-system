import React, { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { collection, query, orderBy, onSnapshot, addDoc } from "firebase/firestore";
import { EmailLog } from "../types";
import { Mail, X, Calendar, ArrowRight, Trash2 } from "lucide-react";

interface EmailLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Function to log an email easily from anywhere in the application
export async function logSystemEmail(to: string, subject: string, body: string) {
  try {
    await addDoc(collection(db, "emails_log"), {
      to,
      subject,
      body,
      sentAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("이메일 로그 저장 중 오류 발생:", err);
  }
}

export default function EmailLogModal({ isOpen, onClose }: EmailLogModalProps) {
  const [logs, setLogs] = useState<EmailLog[]>([]);

  useEffect(() => {
    if (!isOpen) return;

    const q = query(collection(db, "emails_log"), orderBy("sentAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const emailList: EmailLog[] = [];
      snapshot.forEach((doc) => {
        emailList.push({ id: doc.id, ...doc.data() } as EmailLog);
      });
      setLogs(emailList);
    });

    return () => unsubscribe();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-4 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Virtual 알림 이메일 발송 로그</h3>
              <p className="text-xs text-slate-500 font-medium">Nodemailer 연동을 시뮬레이션한 자동 발송 메일 저장소입니다.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                <Mail className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-600">발송된 자동 알림 메일이 없습니다.</p>
              <p className="text-xs text-slate-400 mt-1">원고 제출이나 심사 결과 확인 시 자동으로 알림 메일이 발생합니다.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="bg-white border border-slate-200/60 rounded-xl p-5 shadow-sm hover:shadow-md transition duration-200"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">FROM: system@grad-review.ac.kr</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <span className="font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-medium">TO: {log.to}</span>
                    </div>
                    <span className="text-slate-400 font-mono flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(log.sentAt).toLocaleString()}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 mb-2">
                    제목: {log.subject}
                  </h4>
                  
                  <div className="bg-slate-50/50 rounded-lg p-3 text-xs text-slate-700 font-sans whitespace-pre-line leading-relaxed border border-slate-100">
                    {log.body}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 p-4 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
