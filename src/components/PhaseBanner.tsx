import React, { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { doc, setDoc, onSnapshot } from "firebase/firestore";
import { SystemSettings } from "../types";
import { Calendar, ShieldAlert, CheckCircle, Clock, AlertCircle } from "lucide-react";

interface PhaseBannerProps {
  onPhaseChange?: (phase: 1 | 2 | 3) => void;
  isAdmin?: boolean;
}

export default function PhaseBanner({ onPhaseChange, isAdmin = false }: PhaseBannerProps) {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [currentPhase, setCurrentPhase] = useState<1 | 2 | 3>(1);
  const [timeRemaining, setTimeRemaining] = useState<string>("");
  const [loadError, setLoadError] = useState<string>("");

  useEffect(() => {
    // Try loading from localStorage first (admin may have saved deadlines locally)
    const saved = localStorage.getItem("system_settings");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSettings(parsed);
      } catch {}
    }

    const docRef = doc(db, "system_settings", "default");
    
    // Fallback: Firestore가 5초 내 응답 없으면 로컬 기본 설정 사용
    const fallbackTimer = setTimeout(() => {
      if (!settings) {
        // Try localStorage again in case it was written after initial load
        const retry = localStorage.getItem("system_settings");
        if (retry) {
          try { setSettings(JSON.parse(retry)); return; } catch {}
        }
        const now = new Date();
        const fallbackSettings: SystemSettings = {
          id: "default",
          phase1_start: now.toISOString(),
          phase1_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString(),
          phase2_start: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString(),
          phase2_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14).toISOString(),
          phase3_start: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14).toISOString(),
          phase3_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString(),
        };
        setSettings(fallbackSettings);
        setLoadError("");
      }
    }, 5000);

    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        setLoadError("");
        if (snapshot.exists()) {
          setSettings(snapshot.data() as SystemSettings);
        } else {
          const now = new Date();
          const phase1_start = now.toISOString();
          const phase1_end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString();
          const phase2_start = phase1_end;
          const phase2_end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14).toISOString();
          const phase3_start = phase2_end;
          const phase3_end = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString();

          const initialSettings: SystemSettings = {
            id: "default",
            phase1_start,
            phase1_end,
            phase2_start,
            phase2_end,
            phase3_start,
            phase3_end,
          };
          setDoc(docRef, initialSettings).then(() => {
            setSettings(initialSettings);
          }).catch((err) => {
            console.error("설정 문서 생성 실패:", err);
            setSettings(initialSettings);
          });
        }
      },
      (err) => {
        console.error("Firestore 설정 구독 오류:", err);
        setLoadError("Firestore 접근 권한 없음 (로컬 기본 설정으로 동작)");
        if (!settings) {
          const saved = localStorage.getItem("system_settings");
          if (saved) {
            try { setSettings(JSON.parse(saved)); return; } catch {}
          }
          const now = new Date();
          setSettings({
            id: "default",
            phase1_start: now.toISOString(),
            phase1_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString(),
            phase2_start: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7).toISOString(),
            phase2_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            phase3_start: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14).toISOString(),
            phase3_end: new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString(),
          });
        }
      }
    );

    return () => {
      unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, []);

  // Calculate phase based on current time & poll localStorage for deadline changes
  useEffect(() => {
    if (!settings) return;

    const timer = setInterval(() => {
      // Poll localStorage for deadline changes (admin may have updated them)
      const saved = localStorage.getItem("system_settings");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.phase1_start !== settings.phase1_start ||
              parsed.phase1_end !== settings.phase1_end ||
              parsed.phase2_start !== settings.phase2_start ||
              parsed.phase2_end !== settings.phase2_end) {
            setSettings(parsed);
            return;
          }
        } catch {}
      }

      const now = new Date();
      const p1_start = new Date(settings.phase1_start);
      const p1_end = new Date(settings.phase1_end);
      const p2_start = new Date(settings.phase2_start);
      const p2_end = new Date(settings.phase2_end);
      const p3_start = new Date(settings.phase3_start);

      let computedPhase: 1 | 2 | 3 = 1;
      let targetDeadline = p1_end;
      let prefix = "제출 기한";

      if (now < p1_end) {
        computedPhase = 1;
        targetDeadline = p1_end;
        prefix = "제출 종료까지";
      } else if (now >= p2_start && now < p2_end) {
        computedPhase = 2;
        targetDeadline = p2_end;
        prefix = "심사 종료까지";
      } else if (now >= p3_start) {
        computedPhase = 3;
        targetDeadline = new Date(settings.phase3_end);
        prefix = "결과 발표 중";
      }

      setCurrentPhase(computedPhase);
      if (onPhaseChange) {
        onPhaseChange(computedPhase);
      }

      // Calculate time remaining
      if (computedPhase === 3) {
        setTimeRemaining("모든 심사 일정이 마감되었습니다.");
      } else {
        const diff = targetDeadline.getTime() - now.getTime();
        if (diff <= 0) {
          setTimeRemaining("전환 중...");
        } else {
          const days = Math.floor(diff / (1000 * 60 * 60 * 24));
          const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
          const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
          const seconds = Math.floor((diff % (1000 * 60)) / 1000);
          
          let timestr = "";
          if (days > 0) timestr += `${days}일 `;
          timestr += `${hours.toString().padStart(2, "0")}시간 ${minutes.toString().padStart(2, "0")}분 ${seconds.toString().padStart(2, "0")}초`;
          setTimeRemaining(`${prefix}: ${timestr}`);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [settings, onPhaseChange]);

  const handleOverridePhase = async (phase: 1 | 2 | 3) => {
    if (!settings) return;
    const now = new Date();
    let updatedSettings = { ...settings };

    if (phase === 1) {
      updatedSettings.phase1_start = now.toISOString();
      updatedSettings.phase1_end = new Date(now.getTime() + 1000 * 60 * 60 * 2).toISOString(); // 2 hours
      updatedSettings.phase2_start = updatedSettings.phase1_end;
      updatedSettings.phase2_end = new Date(now.getTime() + 1000 * 60 * 60 * 4).toISOString();
      updatedSettings.phase3_start = updatedSettings.phase2_end;
      updatedSettings.phase3_end = new Date(now.getTime() + 1000 * 60 * 60 * 24).toISOString();
    } else if (phase === 2) {
      updatedSettings.phase1_start = new Date(now.getTime() - 1000 * 60 * 60 * 2).toISOString();
      updatedSettings.phase1_end = now.toISOString();
      updatedSettings.phase2_start = now.toISOString();
      updatedSettings.phase2_end = new Date(now.getTime() + 1000 * 60 * 60 * 2).toISOString();
      updatedSettings.phase3_start = updatedSettings.phase2_end;
      updatedSettings.phase3_end = new Date(now.getTime() + 1000 * 60 * 60 * 24).toISOString();
    } else if (phase === 3) {
      updatedSettings.phase1_start = new Date(now.getTime() - 1000 * 60 * 60 * 4).toISOString();
      updatedSettings.phase1_end = new Date(now.getTime() - 1000 * 60 * 60 * 3).toISOString();
      updatedSettings.phase2_start = new Date(now.getTime() - 1000 * 60 * 60 * 2).toISOString();
      updatedSettings.phase2_end = now.toISOString();
      updatedSettings.phase3_start = now.toISOString();
      updatedSettings.phase3_end = new Date(now.getTime() + 1000 * 60 * 60 * 24).toISOString();
    }

    const docRef = doc(db, "system_settings", "default");
    await setDoc(docRef, updatedSettings);
  };

  if (!settings) {
    return (
      <div className="bg-slate-100 animate-pulse h-14 rounded-xl flex items-center justify-center">
        <span className="text-sm text-slate-400 font-mono">로딩 중...</span>
      </div>
    );
  }

  return (
    <div className="mb-6">
      {loadError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-[11px]">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="text-amber-700">{loadError}</span>
          </div>
          <button onClick={() => setLoadError("")} className="text-amber-400 hover:text-amber-600 font-bold text-sm px-2 leading-none">&times;</button>
        </div>
      )}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Status indicator */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg">
            <Clock className="w-5 h-5 text-slate-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-medium tracking-wider text-slate-400 uppercase">SYSTEM PHASE</span>
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping" />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <span className={`text-sm font-semibold px-2.5 py-0.5 rounded-full ${
                currentPhase === 1 ? "bg-indigo-50 text-indigo-700 border border-indigo-100" :
                currentPhase === 2 ? "bg-amber-50 text-amber-700 border border-amber-100" :
                "bg-emerald-50 text-emerald-700 border border-emerald-100"
              }`}>
                {currentPhase === 1 ? "1단계: 원고 제출 기간" :
                 currentPhase === 2 ? "2단계: 교수 심사 기간" :
                 "3단계: 최종 결과 발표"}
              </span>
              <span className="text-sm text-slate-500 font-medium font-mono">
                {timeRemaining}
              </span>
            </div>
          </div>
        </div>

        {/* Phase Timeline details */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-500">
          <div className={`p-2 rounded-lg border ${currentPhase === 1 ? "bg-indigo-50/50 border-indigo-100 text-indigo-900 font-semibold" : "bg-slate-50/50 border-slate-100"}`}>
            <p className="text-[10px] text-slate-400 uppercase tracking-tight">1. 원고제출</p>
            <p>{new Date(settings.phase1_start).toLocaleDateString()} ~ {new Date(settings.phase1_end).toLocaleDateString()}</p>
          </div>
          <div className={`p-2 rounded-lg border ${currentPhase === 2 ? "bg-amber-50/50 border-amber-100 text-amber-900 font-semibold" : "bg-slate-50/50 border-slate-100"}`}>
            <p className="text-[10px] text-slate-400 uppercase tracking-tight">2. 교수심사</p>
            <p>{new Date(settings.phase2_start).toLocaleDateString()} ~ {new Date(settings.phase2_end).toLocaleDateString()}</p>
          </div>
          <div className={`p-2 rounded-lg border ${currentPhase === 3 ? "bg-emerald-50/50 border-emerald-100 text-emerald-900 font-semibold" : "bg-slate-50/50 border-slate-100"}`}>
            <p className="text-[10px] text-slate-400 uppercase tracking-tight">3. 결과발표</p>
            <p>{new Date(settings.phase3_start).toLocaleDateString()} ~</p>
          </div>
        </div>

        {/* Admin/Demonstration quick simulation override */}
        <div className="flex items-center gap-1.5 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
          <span className="text-xs text-slate-400 font-mono mr-1">시뮬레이터:</span>
          <button
            onClick={() => handleOverridePhase(1)}
            className={`px-2 py-1 text-xs rounded font-mono border transition ${
              currentPhase === 1 ? "bg-indigo-600 border-indigo-600 text-white font-medium shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            제출전환
          </button>
          <button
            onClick={() => handleOverridePhase(2)}
            className={`px-2 py-1 text-xs rounded font-mono border transition ${
              currentPhase === 2 ? "bg-amber-600 border-amber-600 text-white font-medium shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            심사전환
          </button>
          <button
            onClick={() => handleOverridePhase(3)}
            className={`px-2 py-1 text-xs rounded font-mono border transition ${
              currentPhase === 3 ? "bg-emerald-600 border-emerald-600 text-white font-medium shadow-sm" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            결과전환
          </button>
        </div>
      </div>
    </div>
  </div>
  );
}
