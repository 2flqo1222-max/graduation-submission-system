import React, { useState, useEffect } from "react";
import { db } from "../lib/firebase";
import { collection, query, where, getDocs, doc, updateDoc, onSnapshot } from "firebase/firestore";
import { Submission, User, GENRE_LABELS, Poem } from "../types";
import { logSystemEmail } from "./EmailLogModal";
import { 
  CheckCircle, XCircle, FileText, Download, Save, 
  MessageSquare, UserCheck, AlertCircle, BookOpen, AlertTriangle 
} from "lucide-react";

interface ProfessorGradingProps {
  professor: User;
  currentPhase: 1 | 2 | 3;
}

export default function ProfessorGrading({ professor, currentPhase }: ProfessorGradingProps) {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  
  // Grading form states
  const [evalStatus, setEvalStatus] = useState<"대기" | "합격" | "불합격">("대기");
  const [pubStatus, setPubStatus] = useState<"대기" | "수록" | "미수록">("대기");
  const [poemsGrading, setPoemsGrading] = useState<Poem[]>([]);
  const [comment, setComment] = useState<string>("");

  const assignedGenre = professor.assignedGenre || "novel";

  // Load submissions for professor's genre
  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, "submissions"), where("genre", "==", assignedGenre));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Submission[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Submission);
      });
      setSubmissions(list);
      
      if (selectedSub) {
        const updated = list.find((s) => s.id === selectedSub.id);
        if (updated) {
          setSelectedSub(updated);
        }
      }
      setLoading(false);
    }, (err) => {
      console.error("Firestore 구독 오류, localStorage로 폴백:", err);
      try {
        const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
        const list = Object.values(submissionsMap).filter((s: any) => s.genre === assignedGenre) as Submission[];
        setSubmissions(list);
      } catch {
        setSubmissions([]);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [assignedGenre]);

  // Set up form when selecting a student
  const handleSelectSubmission = (sub: Submission) => {
    setSelectedSub(sub);
    setEvalStatus(sub.evaluationStatus || "대기");
    setPubStatus(sub.publicationStatus || "대기");
    setComment(sub.evaluationComment || "");
    
    if (sub.genre === "poetry" && sub.poems) {
      setPoemsGrading(sub.poems.map(p => ({
        title: p.title,
        content: p.content,
        publicationStatus: p.publicationStatus || "대기"
      })));
    }
  };

  // Toggle Poetry Individual piece status
  const handlePoemPubToggle = (index: number, status: "수록" | "미수록") => {
    if (currentPhase !== 2) return;
    const updated = [...poemsGrading];
    updated[index] = { ...updated[index], publicationStatus: status };
    setPoemsGrading(updated);
  };

  // Submit Evaluation
  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSub) return;
    
    if (currentPhase !== 2) {
      alert("현재 심사 평가 입력 기간이 아닙니다.");
      return;
    }

    if (evalStatus === "대기") {
      alert("합격 혹은 불합격 판정을 정확히 지정해 주세요.");
      return;
    }

    setSaving(true);
    // Determine combined publication status (needed in both try and catch)
    let finalPubStatus = pubStatus;
    if (selectedSub.genre === "poetry") {
      const hasSelected = poemsGrading.some(p => p.publicationStatus === "수록");
      finalPubStatus = hasSelected ? "수록" : "미수록";
    }

    try {
      const docRef = doc(db, "submissions", selectedSub.id);
      
      const updates: Partial<Submission> = {
        evaluationStatus: evalStatus,
        publicationStatus: finalPubStatus,
        poems: selectedSub.genre === "poetry" ? poemsGrading : [],
        evaluationComment: comment,
        evaluatorId: professor.name,
        evaluatedAt: new Date().toISOString(),
      };

      await updateDoc(docRef, updates);
      
      alert(`${selectedSub.studentName} 학생의 원고 심사 정보가 성공적으로 반영되었습니다.`);
      
      // Dispatch virtual alert email when evaluation is committed
      // (Student can view results instantly or gets emailed, simulated via email logs)
      const mailBody = `안녕하세요, ${selectedSub.studentName} 학생.
      
귀하가 제출하신 국어국문학과 졸업작품 [${selectedSub.title || "시 선집"}] 원고의 심사 평가 및 수록 여부가 완료되었습니다.

■ 심사 판정 결과:
- 학과 판정: ${evalStatus === "합격" ? "합격 (Pass) 🎉" : "불합격 (Fail)"}
- 책자 수록 선정 여부: ${finalPubStatus === "수록" ? "선정됨" : "미선정"}
- 심사의견: ${comment || "(없음)"}

졸업 관련 추가 세부 안내 사항은 학과사무실 혹은 학생용 포털 공지사항을 참조해 주시기 바랍니다.

- 국어국문학과 학과사무실 -`;

      await logSystemEmail(
        selectedSub.email, 
        `[국어국문학과] 졸업작품 심사 결과 통보증 (${selectedSub.studentName})`, 
        mailBody
      );

    } catch (err: any) {
      console.error("평가 저장 오류:", err);
      // Offline fallback
      if (err.code === "permission-denied" || err.code === "unavailable") {
        const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
        if (submissionsMap[selectedSub.id]) {
          submissionsMap[selectedSub.id] = {
            ...submissionsMap[selectedSub.id],
            evaluationStatus: evalStatus,
            publicationStatus: finalPubStatus,
            poems: selectedSub.genre === "poetry" ? poemsGrading : [],
            evaluationComment: comment,
            evaluatorId: professor.name,
            evaluatedAt: new Date().toISOString(),
          };
          localStorage.setItem("submissions", JSON.stringify(submissionsMap));
        }
        alert(`${selectedSub.studentName} 학생의 심사 정보가 로컬에 저장되었습니다. (Firebase 권한 필요)`);
      } else {
        alert("평가 저장 실패: " + err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  // Download PDF plagiarism file
  const handleViewPDF = (sub: Submission) => {
    if (!sub.plagiarismFileData) {
      alert("표절검사확인서 원본 파일이 업로드되지 않았습니다.");
      return;
    }
    const a = document.createElement("a");
    a.href = sub.plagiarismFileData;
    a.download = sub.plagiarismFileName || `표절검사확인서_${sub.studentName}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Student Submission List */}
      <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col h-[75vh]">
        <div className="pb-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-indigo-600" />
            내 담당 장르 수강생 목록
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            장르: <strong className="text-indigo-700">{GENRE_LABELS[assignedGenre]}</strong> ({submissions.length}명 접수)
          </p>
        </div>

        {/* Submissions list */}
        <div className="flex-1 overflow-y-auto space-y-2 mt-4 pr-1">
          {submissions.length === 0 ? (
            <div className="text-center py-16 text-slate-400 text-xs">
              접수된 학생 졸업작품 원고가 없습니다.
            </div>
          ) : (
            submissions.map((sub) => {
              const hasGraded = sub.evaluationStatus !== "대기";
              return (
                <button
                  key={sub.id}
                  onClick={() => handleSelectSubmission(sub)}
                  className={`w-full text-left p-3.5 border rounded-xl transition flex items-center justify-between gap-3 ${
                    selectedSub?.id === sub.id 
                      ? "border-indigo-600 bg-indigo-50/20 shadow-sm" 
                      : "border-slate-100 hover:border-slate-300 hover:bg-slate-50/50"
                  }`}
                >
                  <div className="truncate flex-1">
                    <p className="text-xs font-mono font-semibold text-slate-400">학번 {sub.studentId}</p>
                    <h4 className="text-sm font-bold text-slate-900 truncate mt-0.5">{sub.studentName}</h4>
                    <p className="text-[11px] text-slate-500 truncate font-mono mt-0.5">
                      표절율: <span className={sub.plagiarismRate >= 15 ? "text-rose-600 font-bold" : "text-slate-700"}>{sub.plagiarismRate}%</span>
                    </p>
                  </div>
                  
                  <div className="text-right shrink-0">
                    {hasGraded ? (
                      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded ${
                        sub.evaluationStatus === "합격" ? "bg-indigo-50 text-indigo-700 border border-indigo-100" : "bg-rose-50 text-rose-700 border border-rose-100"
                      }`}>
                        {sub.evaluationStatus === "합격" ? "합격" : "불합격"}
                      </span>
                    ) : (
                      <span className="inline-block text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded">
                        대기
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Submission Details & Grading form */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        {!selectedSub ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-16 text-center shadow-sm h-[75vh] flex flex-col items-center justify-center">
            <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-4">
              <BookOpen className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-slate-800">심사할 수강생 원고를 선택해 주세요</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">좌측 목록에서 학생 이름을 클릭하면 해당 원고 상세 조회 및 심사 평가란이 우측에 나타납니다.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Student metadata and Plagiarism verification panel */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 font-mono">STUDENT DETAILS</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                    <span className="text-xs font-semibold text-indigo-700 font-mono">{GENRE_LABELS[selectedSub.genre]}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {selectedSub.studentName} ({selectedSub.studentId})
                  </h3>
                </div>

                {/* PDF and info triggers */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleViewPDF(selectedSub)}
                    className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl px-3.5 py-2 transition"
                  >
                    <FileText className="w-4 h-4 text-rose-500" />
                    표절검사확인서.pdf
                  </button>
                </div>
              </div>

              {/* Status statistics row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
                <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                  <p className="text-slate-400">게재 동의 여부</p>
                  <p className={`text-sm font-bold mt-1 ${selectedSub.pubConsent ? "text-indigo-600" : "text-amber-600"}`}>
                    {selectedSub.pubConsent ? "책자 수록 동의" : "수록 미동의"}
                  </p>
                </div>
                <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                  <p className="text-slate-400">학생 표절율 수치</p>
                  <p className={`text-sm font-bold mt-1 ${selectedSub.plagiarismRate >= 15 ? "text-rose-600" : "text-slate-800"}`}>
                    {selectedSub.plagiarismRate}% {selectedSub.plagiarismRate >= 15 ? "(제한수준)" : "(검증통과)"}
                  </p>
                </div>
                <div className="p-3 bg-slate-50/50 rounded-xl border border-slate-100">
                  <p className="text-slate-400">원고 글자 수</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">
                    {selectedSub.genre !== "poetry" 
                      ? `${(selectedSub.content || "").length.toLocaleString()} 자` 
                      : `10편 합산 ${(selectedSub.poems || []).reduce((sum, p) => sum + p.content.length, 0).toLocaleString()} 자`}
                  </p>
                </div>
              </div>
            </div>

            {/* Read Work Body Panel */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-4">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">제출된 졸업작품 원고 내용</h4>
              
              {selectedSub.genre !== "poetry" ? (
                /* Genre A: Novel/Criticism view */
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-slate-900 border-l-4 border-indigo-600 pl-3 py-0.5">
                    제목: {selectedSub.title || "(제목 없음)"}
                  </h2>
                  <div className="bg-slate-50/50 rounded-xl p-5 border border-slate-150 max-h-[350px] overflow-y-auto font-sans text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {selectedSub.content}
                  </div>
                </div>
              ) : (
                /* Genre B: Poetry view */
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-800">시 선집 (총 10편 원고)</h3>
                  
                  <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                    {(selectedSub.poems || []).map((poem, i) => (
                      <div key={i} className="border border-slate-100 rounded-xl p-4 bg-slate-50/30">
                        <p className="text-[10px] font-bold text-indigo-600 font-mono">제 {i + 1} 편</p>
                        <h4 className="text-sm font-bold text-slate-900 mt-1">제목: {poem.title}</h4>
                        <div className="mt-2.5 p-3.5 bg-white border border-slate-100 rounded-lg text-xs leading-relaxed text-slate-600 font-serif whitespace-pre-line">
                          {poem.content}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Evaluation & Grading Form Panel */}
            <form onSubmit={handleSaveEvaluation} className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-6">
              <div className="pb-3 border-b border-slate-100">
                <h4 className="text-sm font-bold text-slate-950">지도 교수 심사 평가 및 서명 입력란</h4>
                <p className="text-xs text-slate-500 mt-0.5">합격 통과 판정 및 수록 배정 정보를 신중히 입력하고 저장하세요.</p>
              </div>

              {/* Pass/Fail choices */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">졸업작품 최종 합/불 판정</label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={currentPhase !== 2}
                      onClick={() => setEvalStatus("합격")}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 border rounded-xl cursor-pointer text-xs font-bold transition ${
                        evalStatus === "합격" ? "border-indigo-600 bg-indigo-50/25 text-indigo-700 shadow-sm" : "border-slate-200 hover:bg-slate-50 text-slate-500"
                      }`}
                    >
                      <CheckCircle className="w-4 h-4 text-indigo-600" />
                      합격 (Pass)
                    </button>
                    
                    <button
                      type="button"
                      disabled={currentPhase !== 2}
                      onClick={() => setEvalStatus("불합격")}
                      className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 border rounded-xl cursor-pointer text-xs font-bold transition ${
                        evalStatus === "불합격" ? "border-rose-600 bg-rose-50/25 text-rose-700 shadow-sm" : "border-slate-200 hover:bg-slate-50 text-slate-500"
                      }`}
                    >
                      <XCircle className="w-4 h-4 text-rose-600" />
                      불합격 (Fail)
                    </button>
                  </div>
                </div>

                {/* General publication option if NOT poetry */}
                {selectedSub.genre !== "poetry" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      졸업작품집 책자 수록 배정 여부
                    </label>
                    
                    {!selectedSub.pubConsent ? (
                      <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-[11px] text-amber-800 font-medium leading-relaxed flex items-center gap-1.5 h-11">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>학생이 게재에 비동의하여, 수록 배정이 원천 차단됩니다.</span>
                      </div>
                    ) : (
                      <div className="flex gap-3">
                        <button
                          type="button"
                          disabled={currentPhase !== 2}
                          onClick={() => setPubStatus("수록")}
                          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 border rounded-xl cursor-pointer text-xs font-bold transition ${
                            pubStatus === "수록" ? "border-indigo-600 bg-indigo-50/25 text-indigo-700 shadow-sm" : "border-slate-200 hover:bg-slate-50 text-slate-500"
                          }`}
                        >
                          수록 선정
                        </button>
                        <button
                          type="button"
                          disabled={currentPhase !== 2}
                          onClick={() => setPubStatus("미수록")}
                          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 border rounded-xl cursor-pointer text-xs font-bold transition ${
                            pubStatus === "미수록" ? "border-slate-200 bg-slate-50 text-slate-500 shadow-sm" : "border-slate-200 hover:bg-slate-50 text-slate-500"
                          }`}
                        >
                          미수록 지정
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Special notice for poetry book publication */
                  <div className="flex items-center">
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 text-xs text-slate-600 leading-relaxed">
                      <strong className="text-indigo-600 font-semibold">시 장르는 특수 규정 적용:</strong> 학생의 게재 동의 여부에 따라 하단의 시 10편 각각 마다 개별 수록 여부를 지정할 수 있습니다.
                    </div>
                  </div>
                )}
              </div>

              {/* Special Poetry individual toggles inside evaluation */}
              {selectedSub.genre === "poetry" && (
                <div className="bg-indigo-50/15 border border-indigo-100 rounded-2xl p-5 space-y-3">
                  <div className="flex justify-between items-center pb-2 border-b border-indigo-100/50">
                    <span className="text-xs font-bold text-indigo-700 font-mono">시 10편 개별 수록 지정 체크리스트</span>
                    <span className="text-[11px] text-slate-400">수록 선정된 작품들만 도록에 인쇄됩니다.</span>
                  </div>

                  {!selectedSub.pubConsent ? (
                    <div className="p-3 bg-amber-50 rounded-xl text-xs text-amber-800 font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>학생이 게재 동의를 거부하였으므로 개별 시 수록 체크가 원천 차단됩니다.</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {poemsGrading.map((poem, i) => (
                        <div key={i} className="flex items-center justify-between p-2.5 bg-white border border-slate-200/60 rounded-xl text-xs">
                          <span className="font-semibold text-slate-700 truncate max-w-[140px]" title={poem.title}>
                            제 {i + 1}편: {poem.title}
                          </span>
                          
                          <div className="flex gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={currentPhase !== 2}
                              onClick={() => handlePoemPubToggle(i, "수록")}
                              className={`px-2.5 py-1 rounded text-[10px] font-bold transition ${
                                poem.publicationStatus === "수록" 
                                  ? "bg-indigo-600 text-white shadow-sm" 
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              수록
                            </button>
                            <button
                              type="button"
                              disabled={currentPhase !== 2}
                              onClick={() => handlePoemPubToggle(i, "미수록")}
                              className={`px-2.5 py-1 rounded text-[10px] font-bold transition ${
                                poem.publicationStatus === "미수록" 
                                  ? "bg-slate-600 text-white shadow-sm" 
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              미수록
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Evaluator comment text block */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">지도 교수 심사의견 및 심사평 (학생에게 즉시 전달됨)</label>
                <textarea
                  disabled={currentPhase !== 2}
                  placeholder="졸업 학술 작품에 대한 지도 및 심사 의견을 상세히 서술하여 주십시오."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                  className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-xl px-4 py-3 outline-none transition disabled:bg-slate-50"
                />
              </div>

              {/* Action buttons */}
              <div className="flex justify-end pt-3 border-t border-slate-100">
                {currentPhase === 2 ? (
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl px-6 py-3 shadow-sm hover:shadow-md transition flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? "평가 저장 중..." : "원고 심사 결과 저장 및 알림 메일 발송"}
                  </button>
                ) : (
                  <div className="text-xs text-slate-400 font-semibold bg-slate-100 px-3 py-2 rounded-lg">
                    현재 심사 평가 기간이 마감되었거나 시작 전입니다. (조회만 지원)
                  </div>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
