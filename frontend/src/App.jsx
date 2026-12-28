import { useState, useEffect, useCallback } from "react";
import { FaChevronDown } from "react-icons/fa";
import Calendar from "./components/common/Calendar";
import GameCard from "./components/common/GameCard";
import ApplicationForm from "./components/dangwan/ApplicationForm";
import ApplicationList from "./components/dangwan/ApplicationList";
import JikgwanPanel from "./components/jikgwan/JikgwanPanel";
import JungmoPanel from "./components/jungmo/JungmoPanel";
import AllJungmoList from "./components/jungmo/AllJungmoList";
import DangwanDateList from "./components/dangwan/DangwanDateList";
import AdminPage from "./components/admin/AdminPage";
import HomeView from "./components/home/HomeView";
import BottomNav from "./components/common/BottomNav";
import TransferBoard from "./components/transfer/TransferBoard";
import { getGameByDate, gameDateSet } from "./data/games";
import {
  getApplications,
  saveApplication,
  updateApplication,
  deleteApplication,
  getTotalCount,
  getApplicationSummary,
  getJikgwanList,
  addJikgwan,
  updateJikgwan,
  deleteJikgwan,
  getJikgwanSummary,
  getJungmoList,
  createJungmo,
  updateJungmo,
  deleteJungmo,
  getJungmoSummary,
  getAllJungmo,
  getPastJungmo,
  getJungmoParticipantCounts,
  updateJungmoClosedStatus,
  logAudit,
  getDangwanOpenDates,
  getAllDangwanDates,
} from "./utils/storage";
import { GA } from "./utils/analytics";
import { getKstDate } from "./utils/date";
import "./App.css";

export default function App() {
  const [mainView, setMainView] = useState("home"); // 'home' | 'calendar' | 'dangwan' | 'jungmo' | 'transfer'
  const [selectedDate, setSelectedDate] = useState(null);
  const [activeTab, setActiveTab] = useState("dangwan"); // 'dangwan' | 'jikgwan' | 'jungmo' (캘린더 탭 전용)

  const [dangwanSubTab, setDangwanSubTab] = useState("form");
  const [applications, setApplications] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [editingItem, setEditingItem] = useState(null);

  // 직관 / 정모
  const [jikgwanList, setJikgwanList] = useState([]);
  const [jungmoList, setJungmoList] = useState([]);
  const [jungmoFocusId, setJungmoFocusId] = useState(null);

  // 달력 요약
  const [dangwanSummary, setDangwanSummary] = useState({});
  const [jikgwanSummary, setJikgwanSummary] = useState({});
  const [jungmoSummary, setJungmoSummary] = useState({});
  const [dangwanSummaryLoading, setDangwanSummaryLoading] = useState(true);

  // 정모 전체 리스트 (정모 탭 목록)
  const [allJungmoList, setAllJungmoList] = useState([]);
  const [pastJungmoList, setPastJungmoList] = useState([]);
  const [jungmoParticipantCounts, setJungmoParticipantCounts] = useState({});
  const [allJungmoListLoading, setAllJungmoListLoading] = useState(true);

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [dangwanOpenDates, setDangwanOpenDates] = useState(new Set());
  const [allDangwanDates, setAllDangwanDates] = useState(new Set());
  const [dangwanCanceledDates, setDangwanCanceledDates] = useState(new Map()); // date -> cancel_reason
  const [dangwanDatesLoading, setDangwanDatesLoading] = useState(true);

  // 관리자 페이지
  const [showAdmin, setShowAdmin] = useState(false);
  const [logoTapCount, setLogoTapCount] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const date = params.get('date')
    const tab = params.get('tab')
    GA.pageView(date ? 'calendar' : 'home')
    if (!date) return
    setSelectedDate(date)
    setDangwanSubTab('list')
    if (tab === 'dangwan' || tab === 'jikgwan' || tab === 'jungmo') {
      setMainView('calendar')
      setActiveTab(tab)
    } else {
      setMainView('calendar')
      setActiveTab(gameDateSet.has(date) ? 'dangwan' : 'jikgwan')
    }
  }, [])

  function handleLogoTap() {
    setLogoTapCount(prev => {
      const next = prev + 1;
      if (next >= 5) {
        setShowAdmin(true);
        return 0;
      }
      return next;
    });
  }

  // ── 하단 탭 전환 ─────────────────────────────────────────────

  function handleNavChange(view) {
    GA.mainViewSwitch(view);
    GA.pageView(view);
    setMainView(view);
    setSelectedDate(null);
    setEditingItem(null);
    setJungmoFocusId(null);
  }

  // ── 날짜 선택 (캘린더 탭) ────────────────────────────────────

  function handleSelectDate(dateStr) {
    GA.dateSelect(dateStr);
    setSelectedDate(dateStr);
    setActiveTab(gameDateSet.has(dateStr) ? "dangwan" : "jikgwan");
    setDangwanSubTab("form");
    setEditingItem(null);
  }

  // 홈 화면 "오늘 직관 가요!" 버튼 — 오늘 날짜의 직관 탭으로 바로 이동
  function handleGoToTodayJikgwan() {
    const todayStr = getKstDate();
    GA.mainViewSwitch("calendar");
    GA.pageView("calendar");
    GA.dateSelect(todayStr);
    setSelectedDate(todayStr);
    setActiveTab("jikgwan");
    setDangwanSubTab("form");
    setEditingItem(null);
    setMainView("calendar");
  }

  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;
    async function loadData() {
      setLoading(true);
      try {
        const [apps, jikgwan, jungmo] = await Promise.all([
          getApplications(selectedDate),
          getJikgwanList(selectedDate),
          getJungmoList(selectedDate),
        ]);
        if (!cancelled) {
          setApplications(apps);
          setTotalCount(getTotalCount(apps));
          setJikgwanList(jikgwan);
          setJungmoList(jungmo);
        }
      } catch {
        if (!cancelled) showToast("❌ 데이터를 불러오지 못했어요.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, [selectedDate]);

  const refreshSummary = useCallback(async () => {
    setDangwanSummaryLoading(true);
    try {
      const [dangwan, jikgwan, jungmo] = await Promise.all([
        getApplicationSummary(),
        getJikgwanSummary(),
        getJungmoSummary(),
      ]);
      setDangwanSummary(dangwan);
      setJikgwanSummary(jikgwan);
      setJungmoSummary(jungmo);
    } catch (_) {
    } finally {
      setDangwanSummaryLoading(false);
    }
  }, []);

  useEffect(() => { refreshSummary(); }, [refreshSummary]);

  useEffect(() => {
    getDangwanOpenDates().then(setDangwanOpenDates).catch(() => {});
    getAllDangwanDates()
      .then(rows => {
        setAllDangwanDates(new Set(rows.map(r => r.game_date)));
        setDangwanCanceledDates(new Map(rows.filter(r => r.is_canceled).map(r => [r.game_date, r.cancel_reason])));
      })
      .catch(() => {})
      .finally(() => setDangwanDatesLoading(false));
  }, []);

  useEffect(() => {
    if (mainView !== "jungmo") return;
    setAllJungmoListLoading(true);
    Promise.all([getAllJungmo(), getPastJungmo(), getJungmoParticipantCounts()])
      .then(([list, pastList, counts]) => {
        setAllJungmoList(list);
        setPastJungmoList(pastList);
        setJungmoParticipantCounts(counts);
      })
      .catch(() => {})
      .finally(() => setAllJungmoListLoading(false));
  }, [mainView]);

  function handleDangwanDateSelect(dateStr) {
    setSelectedDate(dateStr);
    setActiveTab("dangwan");
    setDangwanSubTab("form");
    setEditingItem(null);
  }

  function handleJungmoSelect(jungmo) {
    setSelectedDate(jungmo.eventDate);
    setJungmoFocusId(jungmo.id);
    setActiveTab("jungmo");
    setEditingItem(null);
  }

  // ── 단관 신청 핸들러 ─────────────────────────────────────────

  async function handleDangwanSubmit(formData) {
    try {
      if (editingItem) {
        const ok = await updateApplication(selectedDate, editingItem.id, editingItem._password, formData);
        if (!ok) { showToast("❌ 비밀번호가 틀렸어요."); return; }
        logAudit('update', 'dangwan', selectedDate, formData.name, `${formData.count}명`);
        GA.dangwanEdit(selectedDate);
        showToast("✅ 신청 내용을 수정했어요!");
        setEditingItem(null);
      } else {
        await saveApplication(selectedDate, formData);
        logAudit('create', 'dangwan', selectedDate, formData.name, `${formData.count}명`);
        GA.dangwanApply(selectedDate, formData.count);
        showToast("⚾ 단관 신청이 완료됐어요!");
      }
      const apps = await getApplications(selectedDate);
      setApplications(apps);
      setTotalCount(getTotalCount(apps));
      await refreshSummary();
      setDangwanSubTab("list");
    } catch {
      showToast("❌ 저장에 실패했어요. 다시 시도해주세요.");
    }
  }

  function handleEdit(item) {
    setEditingItem(item);
    setDangwanSubTab("form");
  }

  async function handleDelete(id, password) {
    try {
      const target = applications.find(a => a.id === id);
      const ok = await deleteApplication(selectedDate, id, password);
      if (!ok) return false;
      logAudit('delete', 'dangwan', selectedDate, target?.name || '알 수 없음', `${target?.count || 0}명`);
      GA.dangwanDelete(selectedDate);
      const apps = await getApplications(selectedDate);
      setApplications(apps);
      setTotalCount(getTotalCount(apps));
      await refreshSummary();
      showToast("🗑️ 신청이 삭제됐어요.");
      return true;
    } catch {
      showToast("❌ 삭제에 실패했어요. 다시 시도해주세요.");
      return false;
    }
  }

  // ── 직관 핸들러 ──────────────────────────────────────────────

  async function handleJikgwanAdd(data) {
    try {
      await addJikgwan(selectedDate, data);
      logAudit('create', 'jikgwan', selectedDate, data.nickname, data.section || null);
      GA.jikgwanRegister(selectedDate);
      const updated = await getJikgwanList(selectedDate);
      setJikgwanList(updated);
      await refreshSummary();
      showToast("🏟 직관 등록 완료! 오늘도 엘지 화이팅!");
    } catch (e) {
      const msg = e?.message || e?.details || JSON.stringify(e) || "알 수 없는 오류";
      showToast("❌ 직관 등록 실패: " + msg);
    }
  }

  async function handleJikgwanUpdate(id, password, fields) {
    try {
      const ok = await updateJikgwan(id, password, fields);
      if (!ok) return false;
      const updated = await getJikgwanList(selectedDate);
      setJikgwanList(updated);
      showToast("✅ 수정됐어요!");
      return true;
    } catch {
      showToast("❌ 수정에 실패했어요.");
      return false;
    }
  }

  async function handleJikgwanDelete(id, password) {
    try {
      const target = jikgwanList.find(j => j.id === id);
      const ok = await deleteJikgwan(id, password);
      if (!ok) return false;
      logAudit('delete', 'jikgwan', selectedDate, target?.nickname || '알 수 없음', null);
      GA.jikgwanDelete(selectedDate);
      const updated = await getJikgwanList(selectedDate);
      setJikgwanList(updated);
      await refreshSummary();
      showToast("🗑️ 직관 등록이 삭제됐어요.");
      return true;
    } catch {
      showToast("❌ 삭제에 실패했어요.");
      return false;
    }
  }

  // ── 정모 핸들러 ──────────────────────────────────────────────

  async function handleCreateJungmo(eventDate, data) {
    try {
      await createJungmo(eventDate, data);
      logAudit('create', 'jungmo', eventDate, data.title, null);
      GA.jungmoCreate(eventDate);
      if (selectedDate === eventDate) {
        const updated = await getJungmoList(eventDate);
        setJungmoList(updated);
      }
      const [list, counts] = await Promise.all([getAllJungmo(), getJungmoParticipantCounts()]);
      setAllJungmoList(list);
      setJungmoParticipantCounts(counts);
      await refreshSummary();
      showToast("🎮 정모가 열렸어요!");
    } catch (e) {
      showToast("❌ 정모 생성 실패: " + (e?.message || "테이블이 없을 수 있어요"));
    }
  }

  async function handleUpdateJungmo(id, password, data) {
    try {
      const ok = await updateJungmo(id, password, data);
      if (!ok) return false;
      logAudit('update', 'jungmo', selectedDate, data.title, null);
      if (selectedDate) {
        const updated = await getJungmoList(selectedDate);
        setJungmoList(updated);
      }
      const [list, pastList] = await Promise.all([getAllJungmo(), getPastJungmo()]);
      setAllJungmoList(list);
      setPastJungmoList(pastList);
      showToast("✅ 정모 내용을 수정했어요!");
      return true;
    } catch {
      showToast("❌ 수정에 실패했어요.");
      return false;
    }
  }

  async function handleToggleJungmoClosed(id, password, isClosed) {
    try {
      const target = jungmoList.find(j => j.id === id) || allJungmoList.find(j => j.id === id) || pastJungmoList.find(j => j.id === id);
      const ok = await updateJungmoClosedStatus(id, password, isClosed);
      if (!ok) return false;
      logAudit(isClosed ? 'close' : 'reopen', 'jungmo', selectedDate, target?.title || '알 수 없음', null);
      if (selectedDate) {
        const updated = await getJungmoList(selectedDate);
        setJungmoList(updated);
      }
      const [list, pastList] = await Promise.all([getAllJungmo(), getPastJungmo()]);
      setAllJungmoList(list);
      setPastJungmoList(pastList);
      showToast(isClosed ? "🔒 정모를 마감했어요." : "🔓 마감을 취소했어요.");
      return true;
    } catch {
      showToast("❌ 처리에 실패했어요.");
      return false;
    }
  }

  async function handleDeleteJungmo(id, password) {
    try {
      const target = jungmoList.find(j => j.id === id) || allJungmoList.find(j => j.id === id) || pastJungmoList.find(j => j.id === id);
      const ok = await deleteJungmo(id, password);
      if (!ok) return false;
      logAudit('delete', 'jungmo', selectedDate, target?.title || '알 수 없음', null);
      GA.jungmoDelete(selectedDate);
      if (selectedDate) {
        const updated = await getJungmoList(selectedDate);
        setJungmoList(updated);
      }
      const [list, pastList, counts] = await Promise.all([getAllJungmo(), getPastJungmo(), getJungmoParticipantCounts()]);
      setAllJungmoList(list);
      setPastJungmoList(pastList);
      setJungmoParticipantCounts(counts);
      await refreshSummary();
      if (jungmoFocusId === id) {
        setJungmoFocusId(null);
        setSelectedDate(null);
      }
      showToast("🗑️ 정모가 삭제됐어요.");
      return true;
    } catch {
      showToast("❌ 삭제에 실패했어요.");
      return false;
    }
  }

  function showToast(message) {
    setToast(message);
    setTimeout(() => setToast(null), 2800);
  }

  const selectedGame = selectedDate ? getGameByDate(selectedDate) : null;
  const isHomeGame = selectedDate ? gameDateSet.has(selectedDate) : false;

  return (
    <div className="app">
      {/* ── 헤더 ────────────────────────────────────────────── */}
      <header className="app-header">
        <div className="header-inner">
          <div className="header-logo" onClick={handleLogoTap} style={{ cursor: 'pointer', userSelect: 'none' }}>
            <span className="logo-lg">LG</span>
            <span className="logo-twins">TWINS</span>
          </div>
          <div className="header-text">
            <span className="header-brand-ko">엘고리즘</span>
            <span className="header-brand-en">LGORISM</span>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* ── 홈 ───────────────────────────────────────────── */}
        {mainView === "home" && (
          <HomeView allDangwanDates={allDangwanDates} dangwanDatesLoading={dangwanDatesLoading} onNavigate={handleNavChange} onGoToJikgwan={handleGoToTodayJikgwan} />
        )}

        {/* ── 캘린더 ───────────────────────────────────────── */}
        {mainView === "calendar" && (
          <>
            <section className="section" style={{ paddingTop: 0 }}>
              <h2 className="section-heading">📅 경기 일정</h2>
              <Calendar
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                dangwanSummary={dangwanSummary}
                jikgwanSummary={jikgwanSummary}
                jungmoSummary={jungmoSummary}
                dangwanOpenDates={dangwanOpenDates}
              />
            </section>

            {selectedGame && (
              <section className="section game-info-section">
                <h2 className="section-heading">⚾ 경기 정보</h2>
                <GameCard game={selectedGame} date={selectedDate} />
              </section>
            )}

            {selectedDate && (
              <>
                <div className="tab-nav">
                  {isHomeGame && (
                    <button
                      className={`tab-btn ${activeTab === "dangwan" ? "active" : ""} dangwan-tab`}
                      onClick={() => { GA.tabSwitch("dangwan"); setActiveTab("dangwan"); }}
                    >
                      📋 단관
                      {totalCount > 0 && <span className="tab-badge">{totalCount}</span>}
                    </button>
                  )}
                  <button
                    className={`tab-btn ${activeTab === "jikgwan" ? "active" : ""} jikgwan-tab`}
                    onClick={() => { GA.tabSwitch("jikgwan"); setActiveTab("jikgwan"); }}
                  >
                    🏟 직관
                    {jikgwanList.length > 0 && (
                      <span className="tab-badge">{jikgwanList.length}</span>
                    )}
                  </button>
                  <button
                    className={`tab-btn ${activeTab === "jungmo" ? "active" : ""} jungmo-tab`}
                    onClick={() => { GA.tabSwitch("jungmo"); setActiveTab("jungmo"); }}
                  >
                    🎮 정모
                    {jungmoList.length > 0 && (
                      <span className="tab-badge">{jungmoList.length}</span>
                    )}
                  </button>
                </div>

                <section className="section tab-content">
                  {loading ? (
                    <div className="loading-card">
                      <span className="loading-spinner" />
                      <p>불러오는 중...</p>
                    </div>
                  ) : (
                    <>
                      {activeTab === "dangwan" && isHomeGame && (
                        <DangwanApplyBlock
                          selectedDate={selectedDate}
                          dangwanOpenDates={dangwanOpenDates}
                          dangwanCanceledDates={dangwanCanceledDates}
                          applications={applications}
                          totalCount={totalCount}
                          dangwanSubTab={dangwanSubTab}
                          setDangwanSubTab={setDangwanSubTab}
                          editingItem={editingItem}
                          setEditingItem={setEditingItem}
                          onSubmit={handleDangwanSubmit}
                          onEdit={handleEdit}
                          onDelete={handleDelete}
                        />
                      )}
                      {activeTab === "jikgwan" && (
                        <JikgwanPanel
                          selectedDate={selectedDate}
                          jikgwanList={jikgwanList}
                          onAdd={handleJikgwanAdd}
                          onUpdate={handleJikgwanUpdate}
                          onDelete={handleJikgwanDelete}
                        />
                      )}
                      {activeTab === "jungmo" && (
                        <JungmoPanel
                          selectedDate={selectedDate}
                          jungmoList={jungmoList}
                          onCreateJungmo={handleCreateJungmo}
                          onDeleteJungmo={handleDeleteJungmo}
                          onUpdateJungmo={handleUpdateJungmo}
                          onToggleClosed={handleToggleJungmoClosed}
                        />
                      )}
                    </>
                  )}
                </section>
              </>
            )}

            {!selectedDate && (
              <div className="guide-card">
                <span className="guide-icon">☝️</span>
                <p className="guide-text">날짜를 눌러보세요!</p>
                <p className="guide-sub">경기 관람, 직관 참여, 정모까지 한 곳에서!</p>
              </div>
            )}
          </>
        )}

        {/* ── 단관 (목록 → 신청) ──────────────────────────────── */}
        {mainView === "dangwan" && (
          <section className="section" style={{ paddingTop: 0 }}>
            {!selectedDate ? (
              <DangwanDateList
                dangwanSummary={dangwanSummary}
                dangwanOpenDates={dangwanOpenDates}
                onSelectDate={handleDangwanDateSelect}
                loading={dangwanSummaryLoading}
              />
            ) : (
              <>
                <button className="back-to-list-btn" onClick={() => setSelectedDate(null)}>← 목록으로</button>
                {selectedGame && (
                  <div style={{ marginTop: 12, marginBottom: 14 }}>
                    <GameCard game={selectedGame} date={selectedDate} />
                  </div>
                )}
                {loading ? (
                  <div className="loading-card">
                    <span className="loading-spinner" />
                    <p>불러오는 중...</p>
                  </div>
                ) : (
                  <DangwanApplyBlock
                    selectedDate={selectedDate}
                    dangwanOpenDates={dangwanOpenDates}
                    dangwanCanceledDates={dangwanCanceledDates}
                    applications={applications}
                    totalCount={totalCount}
                    dangwanSubTab={dangwanSubTab}
                    setDangwanSubTab={setDangwanSubTab}
                    editingItem={editingItem}
                    setEditingItem={setEditingItem}
                    onSubmit={handleDangwanSubmit}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                  />
                )}
              </>
            )}
          </section>
        )}

        {/* ── 정모 (목록 → 상세) ──────────────────────────────── */}
        {mainView === "jungmo" && (
          <section className="section" style={{ paddingTop: 0 }}>
            {!selectedDate ? (
              <AllJungmoList
                jungmoList={allJungmoList}
                pastJungmoList={pastJungmoList}
                participantCounts={jungmoParticipantCounts}
                onSelectJungmo={handleJungmoSelect}
                onCreateJungmo={handleCreateJungmo}
                loading={allJungmoListLoading}
              />
            ) : (
              <>
                <button
                  className="back-to-list-btn"
                  onClick={() => { setSelectedDate(null); setJungmoFocusId(null); }}
                >← 목록으로</button>
                <div style={{ marginTop: 12 }}>
                  <JungmoPanel
                    selectedDate={selectedDate}
                    jungmoList={jungmoList}
                    focusId={jungmoFocusId}
                    onCreateJungmo={handleCreateJungmo}
                    onDeleteJungmo={handleDeleteJungmo}
                    onUpdateJungmo={handleUpdateJungmo}
                    onToggleClosed={handleToggleJungmoClosed}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {/* ── 양도 ─────────────────────────────────────────── */}
        {mainView === "transfer" && (
          <section className="section">
            <TransferBoard onToast={showToast} />
          </section>
        )}
      </main>

      {toast && (
        <div className="toast" role="status">{toast}</div>
      )}

      {showAdmin && (
        <AdminPage
          onClose={() => setShowAdmin(false)}
          onDangwanChange={(openDates, allDates) => {
            setDangwanOpenDates(openDates)
            if (allDates) setAllDangwanDates(new Set([...allDates].map(r => typeof r === 'string' ? r : r.game_date)))
            getAllDangwanDates().then(rows => {
              setAllDangwanDates(new Set(rows.map(r => r.game_date)))
              setDangwanCanceledDates(new Map(rows.filter(r => r.is_canceled).map(r => [r.game_date, r.cancel_reason])))
            }).catch(() => {})
          }}
        />
      )}

      <BottomNav active={mainView} onChange={handleNavChange} />
    </div>
  );
}

// ── 단관 신청 블록 (캘린더 탭 / 단관 탭 공용) ─────────────────────
function DangwanApplyBlock({
  selectedDate,
  dangwanOpenDates,
  dangwanCanceledDates,
  applications,
  totalCount,
  dangwanSubTab,
  setDangwanSubTab,
  editingItem,
  setEditingItem,
  onSubmit,
  onEdit,
  onDelete,
}) {
  const selectedGame = getGameByDate(selectedDate);
  const [showCanceledList, setShowCanceledList] = useState(false);
  return (
    <div className="dangwan-section">
      {dangwanCanceledDates?.has(selectedDate) ? (
        <>
          <div className="dangwan-closed-card">
            <span className="dangwan-closed-icon">😢</span>
            <p className="dangwan-closed-text">단관이 취소되었습니다 ㅠ</p>
            <p className="dangwan-closed-sub">
              {dangwanCanceledDates.get(selectedDate) || '다음 기회에 만나요'}
            </p>
          </div>
          {applications.length > 0 && (
            <div className="dangwan-canceled-list-section">
              <button
                className="dangwan-canceled-list-toggle"
                onClick={() => setShowCanceledList((v) => !v)}
              >
                <span className="dangwan-canceled-list-label">신청 목록 보기</span>
                <span className="dangwan-canceled-list-count">{totalCount}명</span>
                <FaChevronDown className={`dangwan-canceled-list-chevron ${showCanceledList ? "open" : ""}`} />
              </button>
              {showCanceledList && (
                <ApplicationList
                  applications={applications}
                  totalCount={totalCount}
                  selectedDate={selectedDate}
                  readOnly
                />
              )}
            </div>
          )}
        </>
      ) : !dangwanOpenDates.has(selectedDate) && applications.length > 0 ? (
        <>
          <div className="dangwan-closed-banner">🔴 단관 마감</div>
          <ApplicationList
            applications={applications}
            totalCount={totalCount}
            selectedDate={selectedDate}
            readOnly
          />
        </>
      ) : !dangwanOpenDates.has(selectedDate) ? (
        <div className="dangwan-closed-card">
          <span className="dangwan-closed-icon">📋</span>
          <p className="dangwan-closed-text">단관 일정이 없습니다</p>
          <p className="dangwan-closed-sub">관리자가 단관을 열면 신청할 수 있어요</p>
        </div>
      ) : (
        <>
          <div className="sub-tab-nav">
            <button
              className={`sub-tab-btn ${dangwanSubTab === "form" ? "active" : ""}`}
              onClick={() => setDangwanSubTab("form")}
            >
              📝 신청하기
              {editingItem && <span className="tab-dot" />}
            </button>
            <button
              className={`sub-tab-btn ${dangwanSubTab === "list" ? "active" : ""}`}
              onClick={() => setDangwanSubTab("list")}
            >
              👥 신청 목록
              {totalCount > 0 && <span className="tab-badge">{totalCount}</span>}
            </button>
          </div>
          {dangwanSubTab === "form" && (
            <ApplicationForm
              selectedDate={selectedDate}
              editingItem={editingItem}
              onSubmit={onSubmit}
              onCancelEdit={() => { setEditingItem(null); setDangwanSubTab("list"); }}
              isClosed={selectedGame?.isClosed || false}
            />
          )}
          {dangwanSubTab === "list" && (
            <ApplicationList
              applications={applications}
              totalCount={totalCount}
              onEdit={onEdit}
              onDelete={onDelete}
              selectedDate={selectedDate}
            />
          )}
        </>
      )}
    </div>
  );
}
