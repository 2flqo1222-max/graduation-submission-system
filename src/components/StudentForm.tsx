import React, { useState, useEffect } from "react";
import { db } from "../lib/firebase";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { Submission, User, Genre, Poem, GENRE_LABELS } from "../types";
import { logSystemEmail } from "./EmailLogModal";
import { 
  FileText, CheckCircle, AlertTriangle, FileUp, Trash2, 
  Save, Eye, Check, AlertCircle, Sparkles, BookOpen 
} from "lucide-react";

interface StudentFormProps {
  student: User;
  currentPhase: 1 | 2 | 3;
}

export default function StudentForm({ student, currentPhase }: StudentFormProps) {
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  
  // Form values
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [pubConsent, setPubConsent] = useState<boolean>(true);
  const [genre, setGenre] = useState<Genre>("novel");
  
  // Genre A fields
  const [title, setTitle] = useState<string>("");
  const [content, setContent] = useState<string>("");
  
  // Genre B fields (Poetry: 10 poems)
  const [poems, setPoems] = useState<Poem[]>(
    Array.from({ length: 10 }, () => ({ title: "", content: "", publicationStatus: "대기" }))
  );
  
  // Plagiarism verification
  const [plagiarismRate, setPlagiarismRate] = useState<number>(0);
  const [plagiarismFileName, setPlagiarismFileName] = useState<string>("");
  const [plagiarismFileData, setPlagiarismFileData] = useState<string>(""); // base64 representation or mockup
  const [fileError, setFileError] = useState<string>("");

  // Validation feedback
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState<string>("");
  
  // Load existing submission if any
  useEffect(() => {
    async function loadSubmission() {
      try {
        const docRef = doc(db, "submissions", student.id);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
          const data = docSnap.data() as Submission;
          fillFormFromSubmission(data);
        } else {
          setEmail(student.email || "");
          setPhone(student.phone || "");
        }
      } catch (err) {
        console.error("원고 로드 오류:", err);
        // Offline fallback: try localStorage
        try {
          const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
          const localData = submissionsMap[student.id] as Submission | undefined;
          if (localData) {
            fillFormFromSubmission(localData);
          } else {
            setEmail(student.email || "");
            setPhone(student.phone || "");
          }
        } catch {
          setEmail(student.email || "");
          setPhone(student.phone || "");
        }
      } finally {
        setLoading(false);
      }
    }

    function fillFormFromSubmission(data: Submission) {
      setSubmission(data);
      setPhone(data.phone || "");
      setEmail(data.email || "");
      setPubConsent(data.pubConsent ?? true);
      setGenre(data.genre || "novel");
      
      if (data.genre !== "poetry") {
        setTitle(data.title || "");
        setContent(data.content || "");
      } else {
        if (data.poems && data.poems.length === 10) {
          setPoems(data.poems);
        } else if (data.poemsJson) {
          try {
            setPoems(JSON.parse(data.poemsJson));
          } catch (e) {}
        }
      }
      
      setPlagiarismRate(data.plagiarismRate || 0);
      setPlagiarismFileName(data.plagiarismFileName || "");
      setPlagiarismFileData(data.plagiarismFileData || "");
    }
    
    loadSubmission();
  }, [student]);

  // Handle Poem updates
  const handlePoemChange = (index: number, field: "title" | "content", value: string) => {
    const updated = [...poems];
    updated[index] = { ...updated[index], [field]: value };
    setPoems(updated);
  };

  // Handle PDF Drag & Drop / File Select
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf") {
      setFileError("표절검사확인서는 PDF 파일 형식만 허용됩니다.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB
      setFileError("파일 용량은 최대 10MB까지 가능합니다.");
      return;
    }

    setFileError("");
    setPlagiarismFileName(file.name);

    // Read file as Base64 representation to store in Firestore
    const reader = new FileReader();
    reader.onload = () => {
      setPlagiarismFileData(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Perform Form Validations
  const validateForm = (): boolean => {
    const errors: string[] = [];

    if (!phone.trim()) errors.push("연락처를 입력해 주세요.");
    if (!email.trim()) errors.push("이메일 주소를 입력해 주세요.");
    if (!plagiarismFileName) errors.push("표절검사확인서(PDF)를 업로드해 주세요.");
    
    // Plagiarism Rate check
    if (plagiarismRate >= 15) {
      errors.push("표절율 15% 이상은 규정상 졸업작품 제출이 완전히 차단됩니다.");
    }
    if (plagiarismRate < 0 || plagiarismRate > 100) {
      errors.push("올바른 표절율(0 ~ 100%)을 기입해 주세요.");
    }

    if (genre !== "poetry") {
      if (!title.trim()) errors.push("작품 제목을 입력해 주세요.");
      
      const wordCount = content.trim().length;
      if (wordCount < 14000) {
        errors.push(`본문 글자 수가 부족합니다. 현재 ${wordCount.toLocaleString()}자 (원고지 70매 기준 공백 포함 14,000자 이상 필수).`);
      }
    } else {
      // Poetry Validation
      let emptyPoemIndex = -1;
      let totalPoemLength = 0;
      
      poems.forEach((p, index) => {
        if (!p.title.trim() || !p.content.trim()) {
          if (emptyPoemIndex === -1) emptyPoemIndex = index;
        }
        totalPoemLength += p.content.trim().length;
      });

      if (emptyPoemIndex !== -1) {
        errors.push(`10편의 시를 모두 작성하셔야 합니다. (제 ${emptyPoemIndex + 1}편 작성 미완료)`);
      }

      if (totalPoemLength < 2000) {
        errors.push(`10편 전체 시 본문 글자 수의 총합이 부족합니다. 현재 ${totalPoemLength.toLocaleString()}자 (공백 포함 2,000자 이상 필수).`);
      }
    }

    setValidationErrors(errors);
    return errors.length === 0;
  };

  // Handle Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPhase !== 1) {
      alert("현재 제출 기간이 아닙니다.");
      return;
    }

    if (!validateForm()) {
      return;
    }

    setSaving(true);
    setSuccessMessage("");
    setValidationErrors([]);

    try {
      const docRef = doc(db, "submissions", student.id);
      
      const newSubmission: Submission = {
        id: student.id,
        studentId: student.id,
        studentName: student.name,
        genre,
        phone,
        email,
        pubConsent,
        title: genre !== "poetry" ? title : "",
        content: genre !== "poetry" ? content : "",
        poems: genre === "poetry" ? poems : [],
        plagiarismRate,
        plagiarismFileName,
        plagiarismFileData,
        submittedAt: new Date().toISOString(),
        evaluationStatus: submission?.evaluationStatus || "대기",
        publicationStatus: submission?.publicationStatus || "대기",
        evaluatorId: submission?.evaluatorId || "",
        evaluatedAt: submission?.evaluatedAt || "",
        evaluationComment: submission?.evaluationComment || "",
      };

      await setDoc(docRef, newSubmission);
      setSubmission(newSubmission);
      
      setSuccessMessage("졸업작품 원고가 성공적으로 접수/수정되었습니다!");

      const genreLabel = GENRE_LABELS[genre];
      const mailBody = `안녕하세요, ${student.name} 학생.
      
귀하의 국어국문학과 졸업작품이 시스템에 성공적으로 접수되었습니다.

■ 접수 세부 정보:
- 학번: ${student.id}
- 이름: ${student.name}
- 신청 장르: ${genreLabel}
- 작품 제목: ${genre !== "poetry" ? title : `${student.name}의 시 10편 선집`}
- 게재 동의 여부: ${pubConsent ? "동의함" : "미동의"}
- 표절율: ${plagiarismRate}% (${plagiarismFileName})
- 접수 일시: ${new Date().toLocaleString()}

제출 기한 내에는 시스템에 재접속하여 원고를 자유롭게 수정 및 보완하실 수 있습니다.
수고 많으셨습니다.

- 국어국문학과 학과사무실 -`;

      await logSystemEmail(email, `[국어국문학과] 졸업작품 접수 완료 증명서 (${student.name})`, mailBody);

    } catch (err: any) {
      console.error("접수 등록 에러:", err);
      if (err.code === "permission-denied" || err.code === "unavailable") {
        // Offline fallback: save to localStorage
        const newSubmission: Submission = {
          id: student.id,
          studentId: student.id,
          studentName: student.name,
          genre,
          phone,
          email,
          pubConsent,
          title: genre !== "poetry" ? title : "",
          content: genre !== "poetry" ? content : "",
          poems: genre === "poetry" ? poems : [],
          plagiarismRate,
          plagiarismFileName,
          plagiarismFileData,
          submittedAt: new Date().toISOString(),
          evaluationStatus: submission?.evaluationStatus || "대기",
          publicationStatus: submission?.publicationStatus || "대기",
          evaluatorId: submission?.evaluatorId || "",
          evaluatedAt: submission?.evaluatedAt || "",
          evaluationComment: submission?.evaluationComment || "",
        };
        const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
        submissionsMap[student.id] = newSubmission;
        localStorage.setItem("submissions", JSON.stringify(submissionsMap));
        setSubmission(newSubmission);
        setSuccessMessage("졸업작품 원고가 로컬에 저장되었습니다! (Firebase 권한 필요)");
      } else {
        setValidationErrors(["데이터 저장 중 오류가 발생했습니다: " + err.message]);
      }
    } finally {
      setSaving(false);
    }
  };

  // Handle Cancellation/Deletion
  const handleDelete = async () => {
    if (currentPhase !== 1) {
      alert("현재 제출 기간이 아닙니다.");
      return;
    }

    if (!window.confirm("제출한 졸업작품을 취소하고 완전히 삭제하시겠습니까? 기록이 소멸됩니다.")) {
      return;
    }

    setSaving(true);
    try {
      await deleteDoc(doc(db, "submissions", student.id));
    } catch (err: any) {
      if (err.code !== "permission-denied" && err.code !== "unavailable") {
        alert("삭제 실패: " + err.message);
        setSaving(false);
        return;
      }
    }
    // Clear localStorage
    const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
    delete submissionsMap[student.id];
    localStorage.setItem("submissions", JSON.stringify(submissionsMap));
    setSubmission(null);

    setTitle("");
    setContent("");
    setPoems(Array.from({ length: 10 }, () => ({ title: "", content: "", publicationStatus: "대기" })));
    setPlagiarismRate(0);
    setPlagiarismFileName("");
    setPlagiarismFileData("");
    setPhone(student.phone || "");
    setEmail(student.email || "");
    setPubConsent(true);

    setSuccessMessage("졸업작품 제출이 성공적으로 취소되고 삭제되었습니다.");

    await logSystemEmail(email, `[국어국문학과] 졸업작품 제출 취소 안내`, `안녕하세요, ${student.name} 학생.

귀하가 제출하신 졸업작품 원고가 성공적으로 철회(삭제)되었습니다.
다시 제출을 원하시는 경우 원고 제출 기한 내에 새롭게 작성하여 주시기 바랍니다.

감사합니다.
- 국어국문학과 학과사무실 -`);
    setSaving(false);
  };

  // Count chars helper
  const getCharCount = () => {
    if (genre !== "poetry") {
      return content.length;
    } else {
      return poems.reduce((sum, p) => sum + p.content.length, 0);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-600">학생 정보 및 접수 데이터 확인 중...</p>
      </div>
    );
  }

  // Calculate character metric values
  const charCount = getCharCount();
  const minRequired = genre !== "poetry" ? 14000 : 2000;
  const isCharValid = charCount >= minRequired;
  const isPlagiarismBlocked = plagiarismRate >= 15;

  return (
    <div className="space-y-6">
      {/* Step Info Status Box */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-4">
            <span className="p-1.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg">
              <Sparkles className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900">내 졸업작품 접수 상태</h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-50/50 rounded-xl p-3 border border-slate-100 font-mono">
              <p className="text-[10px] text-slate-400">제출 학생</p>
              <p className="text-sm font-bold text-slate-900 mt-1">{student.name}</p>
              <p className="text-xs text-slate-500">{student.id}</p>
            </div>
            <div className="bg-slate-50/50 rounded-xl p-3 border border-slate-100 font-mono">
              <p className="text-[10px] text-slate-400">제출 기한</p>
              <p className="text-sm font-bold text-slate-950 mt-1">제1단계</p>
              <p className="text-xs text-slate-500">
                {currentPhase === 1 ? (
                  <span className="text-indigo-600 font-semibold">● 접수 및 수정 가능</span>
                ) : (
                  <span className="text-red-500 font-semibold">● 접수 마감됨</span>
                )}
              </p>
            </div>
            <div className="bg-slate-50/50 rounded-xl p-3 border border-slate-100 font-mono">
              <p className="text-[10px] text-slate-400">최종 원고 접수</p>
              <p className="text-sm font-bold mt-1">
                {submission ? (
                  <span className="text-emerald-600">제출 완료</span>
                ) : (
                  <span className="text-slate-400">미제출</span>
                )}
              </p>
              <p className="text-xs text-slate-400">
                {submission ? new Date(submission.submittedAt).toLocaleDateString() : "-"}
              </p>
            </div>
            <div className="bg-slate-50/50 rounded-xl p-3 border border-slate-100 font-mono">
              <p className="text-[10px] text-slate-400">심사 결과</p>
              <p className="text-sm font-bold mt-1">
                {currentPhase < 3 ? (
                  <span className="text-amber-500">심사 대기</span>
                ) : submission?.evaluationStatus === "합격" ? (
                  <span className="text-indigo-600">합격 (Pass)</span>
                ) : submission?.evaluationStatus === "불합격" ? (
                  <span className="text-rose-600">불합격 (Fail)</span>
                ) : (
                  <span className="text-slate-400">미심사</span>
                )}
              </p>
              <p className="text-[10px] text-slate-400">
                {currentPhase < 3 ? "결과 발표일 공개" : "최종 판정 완료"}
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic warning card regarding Plagiarism and Publication */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-rose-600 mb-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h4 className="text-sm font-bold">표절율 및 제출 규정 안내</h4>
            </div>
            <ul className="text-xs text-slate-500 space-y-1.5 leading-relaxed font-sans list-disc list-inside">
              <li>학과 규정상 <strong className="text-rose-600 font-semibold">표절율이 15% 이상</strong>일 경우, 시스템에서 제출 단추가 영구 차단됩니다.</li>
              <li>소설/희곡/평론: <strong className="text-slate-800">공백 포함 14,000자 이상</strong> 필수.</li>
              <li>시: 10편 개별 작성 및 <strong className="text-slate-800">합계 2,000자 이상</strong> 필수.</li>
            </ul>
          </div>
          
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isPlagiarismBlocked ? "bg-red-500" : isCharValid ? "bg-emerald-500" : "bg-amber-500"}`} />
            <span className="text-xs font-semibold text-slate-700">
              {isPlagiarismBlocked ? "제출 차단 상태 (표절율 기준 초과)" :
               isCharValid ? "필수 규격 충족 완료" : "원고량 규격 미달"}
            </span>
          </div>
        </div>
      </div>

      {/* 3단계 결과 공개 및 통지서 */}
      {currentPhase === 3 && submission && (
        <div className="bg-white border-2 border-indigo-100 rounded-2xl p-6 shadow-md overflow-hidden relative">
          <div className="absolute right-0 top-0 translate-x-1/4 -translate-y-1/4 w-36 h-36 bg-indigo-50 rounded-full -z-10" />
          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-xl border ${
              submission.evaluationStatus === "합격" ? "bg-indigo-50 border-indigo-100 text-indigo-600" : "bg-rose-50 border-rose-100 text-rose-600"
            }`}>
              <BookOpen className="w-6 h-6" />
            </div>
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-500 font-mono">GRADUATION REPORT</span>
                <span className="text-xs text-slate-400">|</span>
                <span className="text-xs text-slate-500 font-mono">{new Date(submission.evaluatedAt || "").toLocaleDateString()} 판정</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {student.name} 학생의 졸업작품 학과 종합 심사 결과 통보서
              </h3>
              
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 pb-4 border-b border-slate-100">
                <div className="font-mono bg-slate-50 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-400">심사 결과</span>
                  <p className={`text-base font-extrabold mt-0.5 ${submission.evaluationStatus === "합격" ? "text-indigo-600" : "text-rose-600"}`}>
                    {submission.evaluationStatus === "합격" ? "합 격 (Pass)" : "불 합 격 (Fail)"}
                  </p>
                </div>
                <div className="font-mono bg-slate-50 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-400">졸업작품집 책자 수록 선정</span>
                  <p className="text-base font-extrabold text-slate-800 mt-0.5">
                    {submission.publicationStatus === "수록" ? "선정 완료 (수록)" : "미수록"}
                  </p>
                </div>
                <div className="font-mono bg-slate-50 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-400">담당 지도 교수 의견</span>
                  <p className="text-xs text-slate-600 font-medium truncate mt-0.5" title={submission.evaluationComment || "의견 없음"}>
                    {submission.evaluationComment || "심사평이 입력되지 않았습니다."}
                  </p>
                </div>
              </div>

              {submission.genre === "poetry" && submission.poems && (
                <div className="mt-4">
                  <p className="text-xs font-bold text-slate-700 mb-2">시 장르별 개별 수록 배정 결과 (교수 채택 현황):</p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {submission.poems.map((poem, i) => (
                      <div key={i} className="border border-slate-100 rounded-lg p-2 bg-white text-xs text-center font-mono shadow-sm">
                        <p className="text-slate-400 font-semibold">제 {i + 1}편</p>
                        <p className="text-slate-800 font-bold truncate mt-0.5" title={poem.title}>{poem.title}</p>
                        <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          poem.publicationStatus === "수록" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-500"
                        }`}>
                          {poem.publicationStatus === "수록" ? "수록" : "미수록"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-400 leading-relaxed pt-2 font-sans">
                ※ 졸업 작품 합격자는 학과 규정에 따라 졸업 요건을 충족하게 됩니다. 불합격한 학생은 다음 학기에 졸업 작품을 다시 준비하여 보완 제출해야 합니다. 추가 문의 사항은 학과사무실로 연락 바랍니다.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Form container */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">졸업작품 원고 제출서 작성</h3>
            <p className="text-xs text-slate-500 mt-0.5">정해진 분량 규격과 게재 동의 여부를 꼼꼼하게 입력해 주세요.</p>
          </div>
          
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="text-slate-400 font-medium">현재 글자 수(공백 포함):</span>
            <span className={`font-bold px-2.5 py-1 rounded-full ${isCharValid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              {charCount.toLocaleString()}자 / {minRequired.toLocaleString()}자 {isCharValid ? "✓" : "미달"}
            </span>
          </div>
        </div>

        {/* Contact info and Consent */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-2">연락처 (수신용 번호)</label>
            <input
              type="text"
              required
              disabled={currentPhase !== 1}
              placeholder="예: 010-1234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition disabled:bg-slate-50 disabled:text-slate-400 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-2">이메일 주소 (알림 접수증 발송)</label>
            <input
              type="email"
              required
              disabled={currentPhase !== 1}
              placeholder="예: email@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none transition disabled:bg-slate-50 disabled:text-slate-400 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-2">졸업작품집 책자 게재 동의</label>
            <div className="flex gap-3 mt-1">
              <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border rounded-xl cursor-pointer text-xs font-semibold transition ${
                pubConsent ? "border-indigo-500 bg-indigo-50/25 text-indigo-700" : "border-slate-200 hover:bg-slate-50 text-slate-500"
              } ${currentPhase !== 1 ? "pointer-events-none opacity-60" : ""}`}>
                <input
                  type="radio"
                  name="pubConsent"
                  checked={pubConsent === true}
                  onChange={() => setPubConsent(true)}
                  className="hidden"
                />
                게재 동의함
              </label>
              <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border rounded-xl cursor-pointer text-xs font-semibold transition ${
                !pubConsent ? "border-amber-500 bg-amber-50/25 text-amber-700" : "border-slate-200 hover:bg-slate-50 text-slate-500"
              } ${currentPhase !== 1 ? "pointer-events-none opacity-60" : ""}`}>
                <input
                  type="radio"
                  name="pubConsent"
                  checked={pubConsent === false}
                  onChange={() => setPubConsent(false)}
                  className="hidden"
                />
                게재 미동의
              </label>
            </div>
          </div>
        </div>

        {/* Genre Selector */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-tight mb-2">제출 작품 장르 선택</label>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {(Object.keys(GENRE_LABELS) as Genre[]).map((g) => (
              <label
                key={g}
                className={`flex flex-col items-center justify-center p-3 border rounded-xl cursor-pointer text-center transition ${
                  genre === g ? "border-indigo-600 bg-indigo-50/30 text-indigo-800 font-bold" : "border-slate-200 hover:bg-slate-50 text-slate-500"
                } ${currentPhase !== 1 ? "pointer-events-none opacity-60" : ""}`}
              >
                <input
                  type="radio"
                  name="genre"
                  checked={genre === g}
                  onChange={() => {
                    setGenre(g);
                    setValidationErrors([]);
                  }}
                  className="hidden"
                />
                <span className="text-xs">{GENRE_LABELS[g]}</span>
                <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                  {g === "poetry" ? "2,000자" : "14,000자"} 이상
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Form Body - Conditional rendering based on Genre */}
        <div className="bg-slate-50/40 border border-slate-150 rounded-2xl p-5">
          {genre !== "poetry" ? (
            /* Genre A: Single Text Block */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider font-mono">GENRE TYPE A: 단일 원고 제출 양식</span>
                <span className="text-xs text-slate-400 font-mono">공백 포함 최소 14,000자 필요</span>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">작품 제목</label>
                <input
                  type="text"
                  required
                  disabled={currentPhase !== 1}
                  placeholder="작품의 제목을 입력해 주세요."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-2.5 outline-none bg-white transition disabled:bg-slate-50 disabled:text-slate-400 font-semibold"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">원고 본문 내용</label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    현재: <strong className={content.length >= 14000 ? "text-emerald-600" : "text-amber-500"}>{content.length.toLocaleString()}자</strong> / 14,000자
                  </span>
                </div>
                <textarea
                  required
                  disabled={currentPhase !== 1}
                  placeholder="이곳에 원고 본문을 직접 기입하거나 복사해서 붙여넣어 주세요. (최소 공백 포함 14,000자 이상)"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={15}
                  className="w-full text-sm border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-3 outline-none bg-white transition disabled:bg-slate-50 disabled:text-slate-400 leading-relaxed font-sans"
                />
              </div>
            </div>
          ) : (
            /* Genre B: 10 Poems Select Block */
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/50">
                <div>
                  <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider font-mono">GENRE TYPE B: 시 및 시 비평 (총 10편 제출 양식)</span>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">각 편마다 제목과 내용을 별도로 기입해 주세요. 총합 2,000자 이상 필수.</p>
                </div>
                <span className="text-xs font-mono font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full">
                  총 글자 수: {charCount.toLocaleString()}자 / 2,000자
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {poems.map((poem, i) => (
                  <div key={i} className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm space-y-3 relative">
                    <div className="absolute right-3 top-3 bg-slate-100 text-slate-500 font-mono text-[10px] font-bold px-2 py-0.5 rounded">
                      제 {i + 1} 편
                    </div>
                    
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">시 제목</label>
                      <input
                        type="text"
                        required
                        disabled={currentPhase !== 1}
                        placeholder={`제 ${i + 1}편 제목`}
                        value={poem.title}
                        onChange={(e) => handlePoemChange(i, "title", e.target.value)}
                        className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none font-semibold transition"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[11px] font-bold text-slate-500">본문 내용</label>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {poem.content.length} 자
                        </span>
                      </div>
                      <textarea
                        required
                        disabled={currentPhase !== 1}
                        placeholder={`제 ${i + 1}편 본문 기입...`}
                        value={poem.content}
                        onChange={(e) => handlePoemChange(i, "content", e.target.value)}
                        rows={6}
                        className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none leading-relaxed transition"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Plagiarism Section */}
        <div className="bg-rose-50/30 border border-rose-100/80 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-rose-800">
            <AlertTriangle className="w-5 h-5" />
            <h4 className="text-sm font-bold">카피킬러(Copy Killer) 표절 검증 확인서 업로드</h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Upload block */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">표절검사확인서 첨부 (PDF, 최대 10MB)</label>
              
              <div className="border-2 border-dashed border-slate-200/80 rounded-xl p-5 text-center bg-white hover:border-indigo-500/80 transition relative cursor-pointer group">
                <input
                  type="file"
                  accept=".pdf"
                  disabled={currentPhase !== 1}
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="p-2 bg-indigo-50 text-indigo-600 rounded-full group-hover:scale-105 transition">
                    <FileUp className="w-5 h-5" />
                  </div>
                  {plagiarismFileName ? (
                    <div>
                      <p className="text-xs font-semibold text-emerald-600 font-mono truncate max-w-[280px]">
                        {plagiarismFileName}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">클릭/드래그하여 다른 파일로 교체</p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-semibold text-slate-600">파일 찾기 또는 드래그 앤 드롭</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">PDF 규격 파일만 지원합니다.</p>
                    </div>
                  )}
                </div>
              </div>
              
              {fileError && <p className="text-xs text-rose-500 font-medium flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> {fileError}</p>}
            </div>

            {/* Right percentage rate entry */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">검증된 표절율 직접 기입 (%)</label>
              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    disabled={currentPhase !== 1}
                    value={plagiarismRate}
                    onChange={(e) => setPlagiarismRate(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
                    className="w-full text-base font-bold font-mono border border-slate-200 focus:border-indigo-500 rounded-xl pl-4 pr-10 py-3 outline-none transition disabled:bg-slate-50"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-slate-400 font-mono">%</span>
                </div>
                
                <div className="text-xs text-slate-500 flex-1 leading-relaxed">
                  표절 검사 확인서에 명시된 공식 표절율을 정확하게 기입해 주세요.
                  <span className="block text-rose-600 font-bold mt-1">※ 15% 이상일 경우 즉시 제출 제한됩니다.</span>
                </div>
              </div>

              {isPlagiarismBlocked && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>표절율이 15% 이상으로 기입되었습니다. 규정 미달로 제출 저장이 완전 차단됩니다.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Validation Errors list */}
        {validationErrors.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-1.5 text-xs text-rose-700 font-medium">
            <p className="font-bold flex items-center gap-1"><AlertCircle className="w-4 h-4" /> 제출 조건 불충족 요건 ({validationErrors.length}건):</p>
            <ul className="list-disc list-inside space-y-1 pl-1">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Success Feedback banner */}
        {successMessage && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-800 font-bold flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Form CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
          {currentPhase === 1 ? (
            <>
              <button
                type="submit"
                disabled={saving || isPlagiarismBlocked}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl py-3 shadow-sm hover:shadow-md transition flex items-center justify-center gap-2 disabled:bg-slate-300 disabled:shadow-none"
              >
                <Save className="w-4 h-4" />
                {saving ? "저장 중..." : submission ? "원고 수정 사항 저장 및 제출" : "졸업작품 최종 원고 접수 등록"}
              </button>

              {submission && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-semibold text-sm rounded-xl px-5 py-3 transition flex items-center justify-center gap-2 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <Trash2 className="w-4 h-4" />
                  제출 취소 및 데이터 삭제
                </button>
              )}
            </>
          ) : (
            <div className="w-full bg-slate-100 text-slate-500 rounded-xl p-3 text-center text-xs font-semibold">
              현재 제출 기한이 마감되어 원고 수정 또는 신규 접수가 불가능합니다. (조회만 지원)
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
