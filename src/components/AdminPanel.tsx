import React, { useState, useEffect } from "react";
import { db } from "../lib/firebase";
import { collection, query, getDocs, doc, setDoc, onSnapshot, addDoc } from "firebase/firestore";
import { Submission, User, Genre, GENRE_LABELS, SystemSettings } from "../types";
import { logSystemEmail } from "./EmailLogModal";
import { 
  Users, Calendar, FileDown, CheckCircle, XCircle, AlertCircle, 
  Plus, Settings, Database, Filter, Search, BookOpen, ShieldAlert, Check
} from "lucide-react";

interface AdminPanelProps {
  currentPhase: 1 | 2 | 3;
}

export default function AdminPanel({ currentPhase }: AdminPanelProps) {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [professors, setProfessors] = useState<User[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  
  // Filters & search
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all");

  // Selection for download
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Add Professor Form
  const [newProfName, setNewProfName] = useState<string>("");
  const [newProfId, setNewProfId] = useState<string>("");
  const [newProfPassword, setNewProfPassword] = useState<string>("");
  const [newProfGenre, setNewProfGenre] = useState<Genre>("novel");

  // Custom deadline pickers
  const [p1Start, setP1Start] = useState<string>("");
  const [p1End, setP1End] = useState<string>("");
  const [p2Start, setP2Start] = useState<string>("");
  const [p2End, setP2End] = useState<string>("");

  const [loading, setLoading] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);

  // Load all submissions, professors, and settings
  useEffect(() => {
    // 1. Submissions realtime listener
    const unsubSubmissions = onSnapshot(collection(db, "submissions"), (snapshot) => {
      const list: Submission[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Submission);
      });
      setSubmissions(list);
      
      const pubReadyIds = list
        .filter((s) => s.evaluationStatus === "합격" && s.publicationStatus === "수록")
        .map((s) => s.id);
      setSelectedIds(pubReadyIds);
      setLoading(false);
    }, (err) => {
      console.error("Firestore 제출 목록 구독 오류, localStorage로 폴백:", err);
      try {
        const submissionsMap = JSON.parse(localStorage.getItem("submissions") || "{}");
        const list = Object.values(submissionsMap) as Submission[];
        setSubmissions(list);
        const pubReadyIds = list
          .filter((s) => s.evaluationStatus === "합격" && s.publicationStatus === "수록")
          .map((s) => s.id);
        setSelectedIds(pubReadyIds);
      } catch {
        setSubmissions([]);
      }
      setLoading(false);
    });

    // 2. Professors list realtime listener
    const qProfs = query(collection(db, "users"));
    const unsubProfs = onSnapshot(qProfs, async (snapshot) => {
      const list: User[] = [];
      snapshot.forEach((doc) => {
        const u = doc.data() as User;
        if (u.role === "professor") {
          list.push(u);
        }
      });
      
      if (list.length === 0) {
        const defaultProfs: User[] = [
          { id: "novel_prof", role: "professor", name: "김소설 교수", password: "123", assignedGenre: "novel" },
          { id: "play_prof", role: "professor", name: "박희곡 교수", password: "123", assignedGenre: "play" },
          { id: "critic_prof", role: "professor", name: "최비평 교수", password: "123", assignedGenre: "criticism" },
          { id: "scenario_prof", role: "professor", name: "이영상 교수", password: "123", assignedGenre: "scenario" },
          { id: "poetry_prof", role: "professor", name: "정시인 교수", password: "123", assignedGenre: "poetry" },
        ];
        for (const prof of defaultProfs) {
          await setDoc(doc(db, "users", prof.id), prof);
        }
        setProfessors(defaultProfs);
      } else {
        setProfessors(list);
      }
    }, (err) => {
      console.error("Firestore 교수 목록 구독 오류, localStorage로 폴백:", err);
      try {
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        const profList = Object.values(usersMap).filter((u: any) => u.role === "professor") as User[];
        if (profList.length === 0) {
          const defaultProfs: User[] = [
            { id: "novel_prof", role: "professor", name: "김소설 교수", password: "123", assignedGenre: "novel" },
            { id: "play_prof", role: "professor", name: "박희곡 교수", password: "123", assignedGenre: "play" },
            { id: "critic_prof", role: "professor", name: "최비평 교수", password: "123", assignedGenre: "criticism" },
            { id: "scenario_prof", role: "professor", name: "이영상 교수", password: "123", assignedGenre: "scenario" },
            { id: "poetry_prof", role: "professor", name: "정시인 교수", password: "123", assignedGenre: "poetry" },
          ];
          const usersMap2 = JSON.parse(localStorage.getItem("users") || "{}");
          for (const prof of defaultProfs) {
            usersMap2[prof.id] = prof;
          }
          localStorage.setItem("users", JSON.stringify(usersMap2));
          setProfessors(defaultProfs);
        } else {
          setProfessors(profList);
        }
      } catch {
        setProfessors([]);
      }
    });

    // 3. Settings subscription
    const unsubSettings = onSnapshot(doc(db, "system_settings", "default"), (snapshot) => {
      if (snapshot.exists()) {
        const s = snapshot.data() as SystemSettings;
        setSettings(s);
        setP1Start(s.phase1_start.substring(0, 16));
        setP1End(s.phase1_end.substring(0, 16));
        setP2Start(s.phase2_start.substring(0, 16));
        setP2End(s.phase2_end.substring(0, 16));
      }
    }, (err) => {
      console.error("Firestore 설정 구독 오류:", err);
    });

    return () => {
      unsubSubmissions();
      unsubProfs();
      unsubSettings();
    };
  }, []);

  // Set precise manual deadlines
  const handleUpdateDeadlines = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    try {
      const updatedSettings: SystemSettings = {
        ...settings,
        phase1_start: new Date(p1Start).toISOString(),
        phase1_end: new Date(p1End).toISOString(),
        phase2_start: new Date(p2Start).toISOString(),
        phase2_end: new Date(p2End).toISOString(),
        phase3_start: new Date(p2End).toISOString(),
      };

      await setDoc(doc(db, "system_settings", "default"), updatedSettings);
      localStorage.setItem("system_settings", JSON.stringify(updatedSettings));
      alert("심사 및 제출 운영 일정이 정상 반영되었습니다.");
    } catch (err: any) {
      if (err.code === "permission-denied" || err.code === "unavailable") {
        const updatedSettings: SystemSettings = {
          ...settings,
          phase1_start: new Date(p1Start).toISOString(),
          phase1_end: new Date(p1End).toISOString(),
          phase2_start: new Date(p2Start).toISOString(),
          phase2_end: new Date(p2End).toISOString(),
          phase3_start: new Date(p2End).toISOString(),
        };
        localStorage.setItem("system_settings", JSON.stringify(updatedSettings));
        setSettings(updatedSettings);
        alert("심사 및 제출 운영 일정이 로컬에 저장되었습니다.");
      } else {
        alert("일정 변경 실패: " + err.message);
      }
    }
  };

  // Add a professor manually
  const handleAddProfessor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfName.trim() || !newProfId.trim() || !newProfPassword.trim()) {
      alert("교수 계정 입력 필드를 완성해 주세요.");
      return;
    }

    try {
      const profUser: User = {
        id: newProfId.trim(),
        role: "professor",
        name: newProfName.trim(),
        password: newProfPassword.trim(),
        assignedGenre: newProfGenre,
      };

      await setDoc(doc(db, "users", profUser.id), profUser);
      alert(`${newProfName} 교수 계정이 성공적으로 등록되었습니다.`);
    } catch (err: any) {
      // Offline fallback
      if (err.code === "permission-denied" || err.code === "unavailable") {
        const profUser: User = {
          id: newProfId.trim(),
          role: "professor",
          name: newProfName.trim(),
          password: newProfPassword.trim(),
          assignedGenre: newProfGenre,
        };
        const usersMap = JSON.parse(localStorage.getItem("users") || "{}");
        usersMap[profUser.id] = profUser;
        localStorage.setItem("users", JSON.stringify(usersMap));
        // Refresh local professor list
        const profList = Object.values(usersMap).filter((u: any) => u.role === "professor") as User[];
        setProfessors(profList);
        alert(`${newProfName} 교수 계정이 로컬에 등록되었습니다.`);
      } else {
        alert("교수 등록 오류: " + err.message);
      }
    }

    setNewProfName("");
    setNewProfId("");
    setNewProfPassword("");
  };

  // Checkbox multi-select helpers
  const handleToggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleSelectAll = () => {
    const pubReadyList = submissions.filter((s) => s.evaluationStatus === "합격" && s.publicationStatus === "수록");
    if (selectedIds.length === pubReadyList.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pubReadyList.map((s) => s.id));
    }
  };

  // Trigger Combined DOCX Download from backend API
  const handleDownloadCombinedDocx = async () => {
    const selectedSubmissions = submissions.filter((s) => selectedIds.includes(s.id));
    if (selectedSubmissions.length === 0) {
      alert("다운로드할 작품을 선택해 주세요.");
      return;
    }

    setDownloading(true);
    try {
      const res = await fetch("/api/download/docx", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ submissions: selectedSubmissions }),
      });

      if (!res.ok) {
        throw new Error("서버 측 워드 병합 컴파일에 실패했습니다.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `국어국문학과_졸업작품합본_${new Date().getFullYear()}_[인쇄본].docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      console.error(err);
      alert("다운로드 실패: " + err.message);
    } finally {
      setDownloading(false);
    }
  };

  // Trigger ZIP Download from backend API
  const handleDownloadZip = async () => {
    const selectedSubmissions = submissions.filter((s) => selectedIds.includes(s.id));
    if (selectedSubmissions.length === 0) {
      alert("다운로드할 작품을 선택해 주세요.");
      return;
    }

    setDownloading(true);
    try {
      const res = await fetch("/api/download/zip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ submissions: selectedSubmissions }),
      });

      if (!res.ok) {
        throw new Error("서버 측 개별 원고 압축에 실패했습니다.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `국어국문학과_졸업작품_개별원고_ZIP_${new Date().getFullYear()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      console.error(err);
      alert("다운로드 실패: " + err.message);
    } finally {
      setDownloading(false);
    }
  };

  // Calculate high-level metrics
  const totalStudents = submissions.length;
  const passCount = submissions.filter((s) => s.evaluationStatus === "합격").length;
  const failCount = submissions.filter((s) => s.evaluationStatus === "불합격").length;
  const pubSelectedCount = submissions.filter((s) => s.evaluationStatus === "합격" && s.publicationStatus === "수록").length;
  const avgPlagiarism = totalStudents > 0 
    ? Math.round(submissions.reduce((sum, s) => sum + s.plagiarismRate, 0) / totalStudents) 
    : 0;

  // Filter submissions list
  const filteredSubmissions = submissions.filter((sub) => {
    const matchesSearch = sub.studentName.includes(searchQuery) || sub.studentId.includes(searchQuery) || (sub.title && sub.title.includes(searchQuery));
    const matchesGenre = selectedGenreFilter === "all" || sub.genre === selectedGenreFilter;
    const matchesStatus = selectedStatusFilter === "all" || 
      (selectedStatusFilter === "pass" && sub.evaluationStatus === "합격") ||
      (selectedStatusFilter === "fail" && sub.evaluationStatus === "불합격") ||
      (selectedStatusFilter === "pub" && sub.publicationStatus === "수록") ||
      (selectedStatusFilter === "pending" && sub.evaluationStatus === "대기");

    return matchesSearch && matchesGenre && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* 1. Realtime Statistics Panel */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm font-mono">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider">TOTAL SUBMISSIONS</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{totalStudents}명</p>
          <span className="text-[10px] text-slate-400">실시간 총 접수 누적</span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm font-mono">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider">AVG PLAGIARISM</span>
          <p className={`text-2xl font-bold mt-1 ${avgPlagiarism >= 15 ? "text-rose-600" : "text-emerald-600"}`}>
            {avgPlagiarism}%
          </p>
          <span className="text-[10px] text-slate-400">학과 평균 카피킬러율</span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm font-mono">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider">PASS RATIO</span>
          <p className="text-2xl font-bold text-indigo-600 mt-1">
            {passCount}명 <span className="text-xs text-slate-400 font-normal">({totalStudents > 0 ? Math.round((passCount/totalStudents)*100) : 0}%)</span>
          </p>
          <span className="text-[10px] text-slate-400">교수 합격 승인</span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm font-mono">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider">FAIL RATIO</span>
          <p className="text-2xl font-bold text-rose-500 mt-1">{failCount}명</p>
          <span className="text-[10px] text-slate-400">불합격 대상</span>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm font-mono">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider">PUBLICATION REGISTERED</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{pubSelectedCount}명</p>
          <span className="text-[10px] text-slate-400">최종 책자 인쇄 선정</span>
        </div>
      </div>

      {/* 2. Operations Configuration Area (Deadlines & Professors) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Deadlines precise setter */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Calendar className="w-5 h-5 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">심사 단계별 정밀 기한 기입 설정</h3>
          </div>

          <form onSubmit={handleUpdateDeadlines} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-500 font-semibold mb-1">제1단계 원고 제출 시작 일시</label>
                <input
                  type="datetime-local"
                  required
                  value={p1Start}
                  onChange={(e) => setP1Start(e.target.value)}
                  className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 font-semibold mb-1">제1단계 원고 제출 종료 일시 (제출 기한)</label>
                <input
                  type="datetime-local"
                  required
                  value={p1End}
                  onChange={(e) => setP1End(e.target.value)}
                  className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-500 font-semibold mb-1">제2단계 교수 심사 시작 일시</label>
                <input
                  type="datetime-local"
                  required
                  value={p2Start}
                  onChange={(e) => setP2Start(e.target.value)}
                  className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 font-semibold mb-1">제2단계 교수 심사 종료 일시 (결과 발표일)</label>
                <input
                  type="datetime-local"
                  required
                  value={p2End}
                  onChange={(e) => setP2End(e.target.value)}
                  className="w-full text-xs border border-slate-200 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 outline-none font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl px-4 py-2.5 transition flex items-center gap-1.5"
              >
                설정 기한 업데이트 저장
              </button>
            </div>
          </form>
        </div>

        {/* Professors accounts directory mapper */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Users className="w-5 h-5 text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">교수 계정 사전 매핑 및 권한 목록</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 text-xs">
            {/* List directory */}
            <div className="md:col-span-7 bg-slate-50/50 rounded-xl p-3 border border-slate-100 max-h-[160px] overflow-y-auto space-y-1.5">
              <p className="text-[10px] text-slate-400 font-bold mb-1">매핑된 교수단 ({professors.length}명)</p>
              {professors.map((p) => (
                <div key={p.id} className="bg-white border border-slate-150 p-2 rounded-lg flex justify-between items-center text-[11px] font-mono shadow-sm">
                  <div>
                    <span className="font-bold text-slate-800">{p.name}</span>
                    <span className="text-slate-400 ml-1">({p.id})</span>
                  </div>
                  <span className="bg-indigo-50 text-indigo-700 font-bold px-1.5 py-0.5 rounded text-[9px]">
                    {p.assignedGenre ? GENRE_LABELS[p.assignedGenre] : "미지정"}
                  </span>
                </div>
              ))}
            </div>

            {/* Quick manual generation Form */}
            <form onSubmit={handleAddProfessor} className="md:col-span-5 space-y-2 text-[11px]">
              <p className="text-[10px] text-slate-400 font-bold">신규 교수 즉시 등록</p>
              
              <input
                type="text"
                placeholder="교수명"
                required
                value={newProfName}
                onChange={(e) => setNewProfName(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="ID"
                  required
                  value={newProfId}
                  onChange={(e) => setNewProfId(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none font-mono"
                />
                <input
                  type="password"
                  placeholder="비밀번호"
                  required
                  value={newProfPassword}
                  onChange={(e) => setNewProfPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none"
                />
              </div>

              <select
                value={newProfGenre}
                onChange={(e) => setNewProfGenre(e.target.value as Genre)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none font-sans"
              >
                {(Object.keys(GENRE_LABELS) as Genre[]).map((g) => (
                  <option key={g} value={g}>{GENRE_LABELS[g]}</option>
                ))}
              </select>

              <button
                type="submit"
                className="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-1.5 rounded-lg flex items-center justify-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                등록
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* 3. Submissions Table & Compiler Download Panel */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
        {/* Filter and Download Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-indigo-600" />
              전 수강생 졸업작품 원고 일괄 수록 관리대장
            </h3>
            <p className="text-xs text-slate-500 mt-1">심사 및 수록 선정 여부를 필터링하고 워드/한글(.docx) 합본 또는 압축ZIP으로 내려받을 수 있습니다.</p>
          </div>

          {/* Action trigger compilation files */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleDownloadCombinedDocx}
              disabled={downloading || selectedIds.length === 0}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl px-4 py-2.5 transition flex items-center gap-1.5 shadow-sm"
            >
              <FileDown className="w-4 h-4" />
              {downloading ? "생성 중..." : `인쇄용 합본 워드 다운로드 (${selectedIds.length}개)`}
            </button>
            <button
              onClick={handleDownloadZip}
              disabled={downloading || selectedIds.length === 0}
              className="bg-slate-800 hover:bg-slate-700 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl px-4 py-2.5 transition flex items-center gap-1.5 shadow-sm"
            >
              <FileDown className="w-4 h-4" />
              {downloading ? "압축 중..." : `개별 원고 ZIP 압축 다운로드 (${selectedIds.length}개)`}
            </button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 border border-slate-150 p-3 rounded-xl text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="학번, 이름, 제목 검색..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-white border border-slate-200 focus:border-indigo-500 rounded-lg pl-9 pr-4 py-1.5 outline-none font-medium min-w-[180px] transition"
              />
            </div>

            {/* Genre Filter */}
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedGenreFilter}
                onChange={(e) => setSelectedGenreFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none font-semibold text-slate-700"
              >
                <option value="all">모든 장르</option>
                {(Object.keys(GENRE_LABELS) as Genre[]).map((g) => (
                  <option key={g} value={g}>{GENRE_LABELS[g]}</option>
                ))}
              </select>
            </div>

            {/* Evaluation Filter */}
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none font-semibold text-slate-700"
            >
              <option value="all">모든 상태</option>
              <option value="pending">심사 대기중</option>
              <option value="pass">교수 합격 (Pass)</option>
              <option value="fail">교수 불합격 (Fail)</option>
              <option value="pub">책자 수록 선정작</option>
            </select>
          </div>

          <div className="text-[11px] font-mono text-slate-400">
            조회 결과: <strong>{filteredSubmissions.length}</strong>건 / 총 {submissions.length}건
          </div>
        </div>

        {/* Database Table view */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 font-bold font-mono tracking-wider uppercase">
                <th className="p-3.5 text-center w-12">
                  <input
                    type="checkbox"
                    checked={submissions.length > 0 && selectedIds.length === submissions.filter((s) => s.evaluationStatus === "합격" && s.publicationStatus === "수록").length}
                    onChange={handleSelectAll}
                    title="수록작 전체선택"
                    className="cursor-pointer"
                  />
                </th>
                <th className="p-3.5">학생 학적</th>
                <th className="p-3.5">장르</th>
                <th className="p-3.5">작품 제목 (및 분량)</th>
                <th className="p-3.5">표절율 (%)</th>
                <th className="p-3.5">동의 여부</th>
                <th className="p-3.5">심사 결과</th>
                <th className="p-3.5">수록 선정 여부</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150 font-medium">
              {filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400 font-medium">
                    필터링 조건과 일치하는 졸업작품 원고가 존재하지 않습니다.
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((sub) => {
                  const isChecked = selectedIds.includes(sub.id);
                  const isEligible = sub.evaluationStatus === "합격" && sub.publicationStatus === "수록";
                  
                  return (
                    <tr 
                      key={sub.id} 
                      className={`hover:bg-slate-50/40 transition duration-150 ${
                        isEligible ? "bg-emerald-50/10" : ""
                      }`}
                    >
                      <td className="p-3.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={!isEligible}
                          onChange={() => handleToggleSelect(sub.id)}
                          title={isEligible ? "원고 인쇄본에 포함" : "합격 및 수록 선정된 원고만 파일 다운로드 가능"}
                          className="cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-900">{sub.studentName}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{sub.studentId}</div>
                      </td>
                      <td className="p-3.5 font-mono text-indigo-700">
                        {GENRE_LABELS[sub.genre]}
                      </td>
                      <td className="p-3.5 truncate max-w-[200px]" title={sub.title}>
                        <div className="font-semibold text-slate-800 truncate">
                          {sub.genre === "poetry" ? "시 10편 선집" : sub.title}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {sub.genre !== "poetry" 
                            ? `${(sub.content || "").length.toLocaleString()} 자`
                            : `10편 합산 ${(sub.poems || []).reduce((sum, p) => sum + p.content.length, 0).toLocaleString()} 자`}
                        </div>
                      </td>
                      <td className="p-3.5 font-mono">
                        <span className={`font-bold ${sub.plagiarismRate >= 15 ? "text-rose-600" : "text-slate-700"}`}>
                          {sub.plagiarismRate}%
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono ${
                          sub.pubConsent ? "bg-indigo-50 text-indigo-700" : "bg-amber-50 text-amber-700"
                        }`}>
                          {sub.pubConsent ? "동의" : "비동의"}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded ${
                          sub.evaluationStatus === "합격" ? "bg-indigo-50 text-indigo-700" : 
                          sub.evaluationStatus === "불합격" ? "bg-rose-50 text-rose-700" : 
                          "bg-slate-100 text-slate-500"
                        }`}>
                          {sub.evaluationStatus}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded ${
                          sub.publicationStatus === "수록" ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-slate-100 text-slate-400"
                        }`}>
                          {sub.publicationStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
