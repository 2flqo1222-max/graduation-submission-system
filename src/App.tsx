import React, { useState, useEffect } from "react";
import { db } from "./lib/firebase";
import { doc, setDoc, getDoc, collection, query, getDocs } from "firebase/firestore";
import { User, Role } from "./types";
import PhaseBanner from "./components/PhaseBanner";
import StudentForm from "./components/StudentForm";
import ProfessorGrading from "./components/ProfessorGrading";
import AdminPanel from "./components/AdminPanel";
import EmailLogModal from "./components/EmailLogModal";
import { 
  GraduationCap, LogOut, Key, UserCheck, Shield, Mail, 
  Sparkles, CheckCircle2, ChevronRight, UserPlus, HelpCircle 
} from "lucide-react";

export default function App() {
  const [activeRole, setActiveRole] = useState<Role>("student");
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentPhase, setCurrentPhase] = useState<1 | 2 | 3>(1);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState<boolean>(false);

  // Authentication inputs
  const [studentId, setStudentId] = useState<string>("");
  const [studentName, setStudentName] = useState<string>("");
  const [studentPassword, setStudentPassword] = useState<string>("");
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);

  const [profId, setProfId] = useState<string>("");
  const [profPassword, setProfPassword] = useState<string>("");

  const [adminPassword, setAdminPassword] = useState<string>("");

  const [loginError, setLoginError] = useState<string>("");

  // Clear errors when switching roles
  useEffect(() => {
    setLoginError("");
    setCurrentUser(null);
  }, [activeRole]);

  // Student instant registration & login
  const handleStudentAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (!studentId.trim() || !studentPassword.trim() || (isRegisterMode && !studentName.trim())) {
      setLoginError("모든 입력 정보를 올바르게 기입해 주세요.");
      return;
    }

    try {
      const userRef = doc(db, "users", studentId.trim());
      const userSnap = await getDoc(userRef);

      if (isRegisterMode) {
        if (userSnap.exists()) {
          setLoginError("이미 해당 학번으로 등록된 계정이 존재합니다. 로그인 모드로 전환하세요.");
          return;
        }

        const newUser: User = {
          id: studentId.trim(),
          role: "student",
          name: studentName.trim(),
          password: studentPassword.trim(),
          studentId: studentId.trim(),
        };

        await setDoc(userRef, newUser);
        // Also save locally for offline fallback
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        usersMap[studentId.trim()] = newUser;
        localStorage.setItem("users", JSON.stringify(usersMap));
        setCurrentUser(newUser);
      } else {
        if (!userSnap.exists()) {
          setLoginError("해당 학번의 계정이 없습니다. 회원가입을 먼저 진행하세요.");
          return;
        }

        const user = userSnap.data() as User;
        if (user.password !== studentPassword.trim()) {
          setLoginError("비밀번호가 일치하지 않습니다.");
          return;
        }

        setCurrentUser(user);
      }
    } catch (err: any) {
      if (err.code === "permission-denied" || err.code === "unavailable") {
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        const existingUser = usersMap[studentId.trim()] as User | undefined;

        if (isRegisterMode) {
          if (existingUser) {
            setLoginError("이미 해당 학번으로 등록된 계정이 존재합니다. 로그인 모드로 전환하세요.");
            return;
          }
          const newUser: User = {
            id: studentId.trim(),
            role: "student",
            name: studentName.trim(),
            password: studentPassword.trim(),
            studentId: studentId.trim(),
          };
          usersMap[studentId.trim()] = newUser;
          localStorage.setItem("users", JSON.stringify(usersMap));
          setCurrentUser(newUser);
        } else {
          if (!existingUser) {
            setLoginError("해당 학번의 계정이 없습니다. 회원가입을 먼저 진행하세요.");
            return;
          }
          if (existingUser.password !== studentPassword.trim()) {
            setLoginError("비밀번호가 일치하지 않습니다.");
            return;
          }
          setCurrentUser(existingUser);
        }
      } else {
        setLoginError("인증 처리 중 오류: " + err.message);
      }
    }
  };

  // Professor quick selection logins
  const handleProfessorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (!profId.trim() || !profPassword.trim()) {
      setLoginError("아이디와 비밀번호를 기입하세요.");
      return;
    }

    try {
      const userRef = doc(db, "users", profId.trim());
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        setLoginError("등록되지 않은 교수 계정입니다. 관리자 등록 현황을 검토하세요.");
        return;
      }

      const user = userSnap.data() as User;
      if (user.password !== profPassword.trim()) {
        setLoginError("비밀번호가 올바르지 않습니다.");
        return;
      }

      setCurrentUser(user);
    } catch (err: any) {
      // Fallback: 오프라인 모드 — localStorage 확인
      if (err.code === "permission-denied" || err.code === "unavailable") {
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        const localUser = usersMap[profId.trim()] as User | undefined;
        if (localUser && localUser.password === profPassword.trim()) {
          setCurrentUser(localUser);
        } else if (localUser && localUser.password !== profPassword.trim()) {
          setLoginError("비밀번호가 올바르지 않습니다.");
        } else {
          setLoginError("등록되지 않은 교수 계정입니다. 관리자 등록 현황을 검토하세요.");
        }
      } else {
        setLoginError("인증 오류: " + err.message);
      }
    }
  };

  // Quick preset login shortcut for testing
  const handleQuickProfLogin = async (id: string) => {
    setProfId(id);
    setProfPassword("123");
    setLoginError("");
    
    try {
      const userRef = doc(db, "users", id);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        setCurrentUser(userSnap.data() as User);
      } else {
        setLoginError(`"${id}" 계정이 Firestore에 존재하지 않습니다. 관리자 페이지에서 교수 계정을 먼저 등록해 주세요.`);
      }
    } catch (err: any) {
      // Fallback: 오프라인 모드
      if (err.code === "permission-denied" || err.code === "unavailable") {
        // Check localStorage first (admin-registered professors)
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        const localProf = usersMap[id] as User | undefined;
        if (localProf) {
          setCurrentUser(localProf);
          return;
        }
        // Fall back to built-in defaults
        const nameMap: Record<string, string> = {
          novel_prof: "김소설 교수",
          play_prof: "박희곡 교수",
          critic_prof: "최비평 교수",
          scenario_prof: "이영상 교수",
          poetry_prof: "정시인 교수",
        };
        const genreMap: Record<string, "novel" | "play" | "criticism" | "scenario" | "poetry"> = {
          novel_prof: "novel",
          play_prof: "play",
          critic_prof: "criticism",
          scenario_prof: "scenario",
          poetry_prof: "poetry",
        };
        const fallbackUser: User = {
          id: id,
          role: "professor",
          name: nameMap[id] || id + " 교수",
          password: "123",
          assignedGenre: genreMap[id] || "novel",
        };
        setCurrentUser(fallbackUser);
      } else {
        setLoginError("로그인 오류: " + err.message);
      }
    }
  };

  // Admin Login
  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (adminPassword === "admin") {
      setCurrentUser({
        id: "admin",
        role: "admin",
        name: "행정직원 마스터",
      });
    } else {
      setLoginError("관리자 비밀번호가 일치하지 않습니다. (기본: admin)");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setStudentId("");
    setStudentName("");
    setStudentPassword("");
    setProfId("");
    setProfPassword("");
    setAdminPassword("");
  };

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col font-sans text-slate-800">
      {/* Dynamic Global Notification Header */}
      <header className="bg-slate-900 text-white py-3.5 px-6 shadow-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600 rounded-xl shadow-lg shadow-indigo-600/30">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-sm md:text-base font-extrabold tracking-tight font-display">
                국어국문학과 졸업학술작품 온라인 접수 및 심사 통합 시스템
              </h1>
              <p className="text-[10px] text-slate-400 font-mono font-medium tracking-wide uppercase">
                DEPARTMENT OF KOREAN LANGUAGE & LITERATURE • MVP GRADUATION PORTAL
              </p>
            </div>
          </div>

          {/* Quick interactive user role selector */}
          <div className="hidden lg:flex items-center gap-1.5 bg-slate-800/80 p-1.5 rounded-xl border border-slate-700">
            <button
              onClick={() => { setActiveRole("student"); handleLogout(); }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                activeRole === "student" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              학생 (Student)
            </button>
            <button
              onClick={() => { setActiveRole("professor"); handleLogout(); }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                activeRole === "professor" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              심사위원 교수 (Professor)
            </button>
            <button
              onClick={() => { setActiveRole("admin"); handleLogout(); }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                activeRole === "admin" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              행정사무실 (Admin)
            </button>
          </div>
        </div>
      </header>

      {/* Main body content wrapper */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8 space-y-6 pb-20">
        
        {/* Phase operational banner */}
        <PhaseBanner onPhaseChange={setCurrentPhase} />

        {/* Dynamic selector for mobile or small screens */}
        <div className="lg:hidden bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-500 font-mono">ROLE SELECT:</span>
          <div className="flex gap-1">
            <button
              onClick={() => { setActiveRole("student"); handleLogout(); }}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                activeRole === "student" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"
              }`}
            >
              학생
            </button>
            <button
              onClick={() => { setActiveRole("professor"); handleLogout(); }}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                activeRole === "professor" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"
              }`}
            >
              교수
            </button>
            <button
              onClick={() => { setActiveRole("admin"); handleLogout(); }}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                activeRole === "admin" ? "bg-indigo-50 text-indigo-700" : "text-slate-500"
              }`}
            >
              관리자
            </button>
          </div>
        </div>

        {/* Dashboard views */}
        {currentUser ? (
          /* Logged In Workspace */
          <div className="space-y-6">
            {/* Header subbar with credentials */}
            <div className="flex items-center justify-between bg-white border border-slate-200/80 p-4 rounded-xl shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-mono font-bold text-slate-500 uppercase">
                  SESSION ACTIVE: {currentUser.role} workspace
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-semibold text-slate-700">
                  {currentUser.name} 님 환영합니다. {currentUser.role === "professor" && `[${currentUser.id}]`}
                </span>
              </div>
              
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 hover:bg-rose-50 text-rose-600 border border-transparent hover:border-rose-100 rounded-lg px-3 py-1.5 text-xs font-bold transition"
              >
                <LogOut className="w-4 h-4" />
                로그아웃
              </button>
            </div>

            {/* Sub views */}
            {currentUser.role === "student" && (
              <StudentForm student={currentUser} currentPhase={currentPhase} />
            )}
            {currentUser.role === "professor" && (
              <ProfessorGrading professor={currentUser} currentPhase={currentPhase} />
            )}
            {currentUser.role === "admin" && (
              <AdminPanel currentPhase={currentPhase} />
            )}
          </div>
        ) : (
          /* Authentication Screen */
          <div className="max-w-md mx-auto py-12">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-md space-y-6">
              
              {/* Login mode descriptions */}
              <div className="text-center space-y-2">
                <h2 className="text-lg font-bold text-slate-900 font-display">
                  {activeRole === "student" ? "국어국문학과 수강 학생 로그인" :
                   activeRole === "professor" ? "심사위원 전용 지도교수 서명" :
                   "학과 학정 행정직원 마스터"}
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed font-sans">
                  {activeRole === "student" ? "별도 승인 절차 없이 학번과 임의 지정 패스워드로 실시간 가입 및 원고 수정이 가능합니다." :
                   activeRole === "professor" ? "행정직원이 사전에 생성해 준 본인의 전담 교수 아이디로 서명 심사하세요." :
                   "제출 현황 모니터링 및 한글/워드 원본 책자 일괄 다운로드를 지원합니다."}
                </p>
              </div>

              {/* Login form rendering */}
              {activeRole === "student" && (
                <form onSubmit={handleStudentAuth} className="space-y-4 text-xs font-sans">
                  {isRegisterMode && (
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">이름</label>
                      <input
                        type="text"
                        required
                        placeholder="이름 입력 (예: 홍길동)"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none font-semibold"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">학번 (8자리)</label>
                    <input
                      type="text"
                      required
                      maxLength={8}
                      placeholder="학번 입력 (예: 20241234)"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none font-mono font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">비밀번호</label>
                    <input
                      type="password"
                      required
                      placeholder="비밀번호 설정/입력"
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none"
                    />
                  </div>

                  {loginError && (
                    <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5" />
                      {loginError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg flex items-center justify-center gap-1 transition"
                  >
                    {isRegisterMode ? <UserPlus className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    {isRegisterMode ? "즉시 가입 후 동의서 작성하기" : "학번 로그인 완료"}
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => { setIsRegisterMode(!isRegisterMode); setLoginError(""); }}
                      className="text-[11px] text-indigo-600 hover:underline font-bold"
                    >
                      {isRegisterMode ? "이미 학번 계정이 있으신가요? 로그인하기" : "가입된 계정이 없으신가요? 즉시가입하기"}
                    </button>
                  </div>
                </form>
              )}

              {activeRole === "professor" && (
                <div className="space-y-4">
                  <form onSubmit={handleProfessorLogin} className="space-y-4 text-xs font-sans">
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">교수 전용 계정 ID</label>
                      <input
                        type="text"
                        required
                        placeholder="아이디 입력"
                        value={profId}
                        onChange={(e) => setProfId(e.target.value)}
                        className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">비밀번호</label>
                      <input
                        type="password"
                        required
                        placeholder="비밀번호 입력"
                        value={profPassword}
                        onChange={(e) => setProfPassword(e.target.value)}
                        className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none"
                      />
                    </div>

                    {loginError && <p className="text-[11px] text-rose-600 font-semibold">{loginError}</p>}

                    <button
                      type="submit"
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg transition"
                    >
                      교수 권한 심사 로그인
                    </button>
                  </form>

                  {/* Quick Shortcut Logins for testing review */}
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <p className="text-[10px] text-slate-400 font-bold font-mono uppercase tracking-wider">
                      ★ 빠른 테스트용 원클릭 심사위원 계정:
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-semibold">
                      <button 
                        onClick={() => handleQuickProfLogin("novel_prof")}
                        className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 truncate"
                      >
                        소설전담 (김소설 교수)
                      </button>
                      <button 
                        onClick={() => handleQuickProfLogin("poetry_prof")}
                        className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 truncate"
                      >
                        시전담 (정시인 교수)
                      </button>
                    </div>
                    <p className="text-[9px] text-slate-400">※ 모든 기본 교수 비밀번호는 123 입니다.</p>
                  </div>
                </div>
              )}

              {activeRole === "admin" && (
                <form onSubmit={handleAdminLogin} className="space-y-4 text-xs font-sans">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">행정직원 마스터 비밀번호</label>
                    <input
                      type="password"
                      required
                      placeholder="기본 비밀번호: admin"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-lg px-3 py-2 outline-none"
                    />
                  </div>

                  {loginError && <p className="text-[11px] text-rose-600 font-semibold">{loginError}</p>}

                  <button
                    type="submit"
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-lg transition shadow-sm"
                  >
                    행정마스터 통제 대시보드 진입
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Floating System Email Log inbox widget for reviewer */}
      <div className="fixed bottom-4 right-4 z-40">
        <button
          onClick={() => setIsEmailModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-full p-3.5 shadow-xl hover:shadow-2xl transition flex items-center justify-center gap-2 group border border-indigo-500"
          title="Virtual Mailbox - 자동 발송 알림 로그조회"
        >
          <Mail className="w-5 h-5" />
          <span className="text-xs font-bold pr-1 max-w-0 overflow-hidden group-hover:max-w-[150px] transition-all duration-300 whitespace-nowrap">
            메일 발송함 (로그)
          </span>
        </button>
      </div>

      <EmailLogModal isOpen={isEmailModalOpen} onClose={() => setIsEmailModalOpen(false)} />
    </div>
  );
}
