/* ==========================================================================
   Hadith Sciences Studio (مختبر علوم الحديث النبوي)
   Interactive Application Engine — Pure Vanilla JS (Zero Build, PWA-Ready)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'hadith-sciences-studio-progress-v1';
  const THEME_KEY = 'hadith-sciences-studio-theme';

  const state = {
    data: null,
    activeView: 'overview',
    selectedPillarId: 'mustalah',
    selectedLabCaseId: null,
    revealedChecks: {}, // { [caseId]: Set<checkId> }
    explorerMode: 'comparisons',
    comparisonFilter: 'الكل',
    treePath: [], // [{ nodeId, answerLabel }]
    treeCurrentNode: null,
    jarhMode: 'ranks',
    practiceMode: 'quiz',
    quizIndex: 0,
    quizAnswered: {}, // { [quizId]: selectedIndex }
    flashcardIndex: 0,
    flashcardFlipped: false,
    refSearchQuery: '',
    progress: {
      completedLabCases: [],
      correctQuizzes: [],
      masteredFlashcards: []
    },
    deferredInstallPrompt: null
  };

  // ---------- Helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.progress.completedLabCases = Array.isArray(parsed.completedLabCases) ? parsed.completedLabCases : [];
        state.progress.correctQuizzes = Array.isArray(parsed.correctQuizzes) ? parsed.correctQuizzes : [];
        state.progress.masteredFlashcards = Array.isArray(parsed.masteredFlashcards) ? parsed.masteredFlashcards : [];
      }
    } catch (_) {
      // Ignore storage errors in private mode
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (_) {
      // Ignore storage errors
    }
    updateHeaderProgress();
  }

  function updateHeaderProgress() {
    if (!state.data) return;
    const totalLab = state.data.sanadLabCases.length;
    const totalQuiz = state.data.quizzes.length;
    const totalFc = state.data.flashcards.length;
    const total = totalLab + totalQuiz + totalFc;
    const doneLab = state.progress.completedLabCases.length;
    const doneQuiz = state.progress.correctQuizzes.length;
    const doneFc = state.progress.masteredFlashcards.length;
    const done = doneLab + doneQuiz + doneFc;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

    const pctEl = $('#settingsProgressPct');
    const sumEl = $('#settingsProgressSummary');
    const barEl = $('#settingsProgressBar');
    const detEl = $('#settingsProgressDetail');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (sumEl) sumEl.textContent = `أتممت ${done} من أصل ${total} نشاطاً تعليمياً وتدريبياً.`;
    if (barEl) barEl.style.width = `${pct}%`;
    if (detEl) {
      detEl.textContent = `مختبر الأسانيد: ${doneLab}/${totalLab} • الاختبارات: ${doneQuiz}/${totalQuiz} • بطاقات المراجعة: ${doneFc}/${totalFc}`;
    }
  }

  // ---------- Theme & PWA ----------
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const preferred = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(preferred);

    $('#themeToggleBtn')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = $('#themeIcon');
    const label = $('#themeLabel');
    if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (label) label.textContent = theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
    const metaTheme = $('#metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#06100d' : '#FAF8F5');
  }

  function initPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    const installBtn = $('#installPwaBtn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });

    installBtn?.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }

  // ---------- Navigation ----------
  function switchView(viewId) {
    state.activeView = viewId;
    $$('.nav-tab').forEach((tab) => {
      const isActive = tab.dataset.view === viewId;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    $$('.view-section').forEach((sec) => {
      const isTarget = sec.id === `view-${viewId}`;
      sec.hidden = !isTarget;
      sec.classList.toggle('active', isTarget);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initNavigation() {
    $$('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    $$('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const target = btn.dataset.jump;
        if (target === 'explorer') {
          state.explorerMode = 'tree';
          syncExplorerSubtabs();
        }
        switchView(target);
      });
    });

    // Settings Modal Controls
    const modal = $('#settingsModal');
    const openSettings = (tabName = 'guide') => {
      if (!modal) return;
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      switchSettingsTab(tabName);
      updateHeaderProgress();
    };
    const closeSettings = () => {
      if (!modal) return;
      modal.hidden = true;
      document.body.style.overflow = '';
    };

    $('#openSettingsBtn')?.addEventListener('click', () => openSettings('guide'));
    $('#openGuideQuickBtn')?.addEventListener('click', () => openSettings('guide'));
    $('#closeSettingsBtn')?.addEventListener('click', closeSettings);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) closeSettings();
    });

    $$('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
    });

    const scrollToPillars = () => {
      switchView('overview');
      setTimeout(() => {
        $('#pillarsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };
    $('#startLearningPathBtn')?.addEventListener('click', scrollToPillars);
    $('#stepCardPillars')?.addEventListener('click', scrollToPillars);

    $('#resetAllProgressBtn')?.addEventListener('click', () => {
      if (!window.confirm('هل تريد مسح جميع سجلات التقدم المحفوظة محلياً والبدء من جديد؟')) return;
      state.progress = { completedLabCases: [], correctQuizzes: [], masteredFlashcards: [] };
      state.revealedChecks = {};
      state.quizAnswered = {};
      saveProgress();
      renderSanadLab();
      renderPractice();
    });

    // Subtabs: Explorer
    $$('[data-explorer-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.explorerMode = btn.dataset.explorerMode;
        syncExplorerSubtabs();
      });
    });

    // Subtabs: Jarh & Ilal
    $$('[data-jarh-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.jarhMode = btn.dataset.jarhMode;
        syncJarhSubtabs();
      });
    });

    // Subtabs: Practice
    $$('[data-practice-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.practiceMode = btn.dataset.practiceMode;
        syncPracticeSubtabs();
      });
    });
  }

  function switchSettingsTab(tabName) {
    $$('[data-settings-tab]').forEach((b) =>
      b.classList.toggle('active', b.dataset.settingsTab === tabName)
    );
    $('#settingsPaneGuide').hidden = tabName !== 'guide';
    $('#settingsPaneSources').hidden = tabName !== 'sources';
    $('#settingsPanePrefs').hidden = tabName !== 'prefs';
  }

  function renderSettingsSources() {
    if (!state.data) return;
    const container = $('#settingsSourcesList');
    if (!container) return;
    container.innerHTML = state.data.references
      .map(
        (group) => `
        <div class="settings-source-item">
          <strong style="color:var(--primary);display:block;margin-bottom:0.35rem;">${escapeHtml(group.category)}</strong>
          ${group.books
            .map(
              (b) => `
              <div style="margin-bottom:0.35rem;">
                • <strong>${escapeHtml(b.title)}</strong> — <span style="color:var(--text-muted);">${escapeHtml(b.author)}</span>
                ${
                  b.shamelaUrl
                    ? ` <a class="shamela-link" href="${escapeHtml(b.shamelaUrl)}" target="_blank" rel="noopener noreferrer">[الشاملة ↗]</a>`
                    : ''
                }
              </div>`
            )
            .join('')}
        </div>`
      )
      .join('');
  }

  function syncExplorerSubtabs() {
    $$('[data-explorer-mode]').forEach((b) =>
      b.classList.toggle('active', b.dataset.explorerMode === state.explorerMode)
    );
    $('#explorerComparisonsPane').hidden = state.explorerMode !== 'comparisons';
    $('#explorerTreePane').hidden = state.explorerMode !== 'tree';
  }

  function syncJarhSubtabs() {
    $$('[data-jarh-mode]').forEach((b) =>
      b.classList.toggle('active', b.dataset.jarhMode === state.jarhMode)
    );
    $('#jarhRanksPane').hidden = state.jarhMode !== 'ranks';
    $('#jarhBioPane').hidden = state.jarhMode !== 'biographies';
    $('#jarhIlalFiqhPane').hidden = state.jarhMode !== 'ilal-fiqh';
  }

  function syncPracticeSubtabs() {
    $$('[data-practice-mode]').forEach((b) =>
      b.classList.toggle('active', b.dataset.practiceMode === state.practiceMode)
    );
    $('#practiceQuizPane').hidden = state.practiceMode !== 'quiz';
    $('#practiceFlashcardsPane').hidden = state.practiceMode !== 'flashcards';
  }

  // ---------- VIEW 1: Overview & Pillars ----------
  function renderOverview() {
    const { pillars, sanadLabCases, comparisons, quizzes, flashcards, references } = state.data;
    const totalBooks = references.reduce((acc, g) => acc + g.books.length, 0);

    $('#heroStats').innerHTML = `
      <div class="stat-tile"><strong>${pillars.length}</strong><span>أركان علمية متكاملة</span></div>
      <div class="stat-tile"><strong>${sanadLabCases.length}</strong><span>حالات في مختبر السند</span></div>
      <div class="stat-tile"><strong>${comparisons.length + quizzes.length}</strong><span>مقارنات واختبارات تطبيقية</span></div>
      <div class="stat-tile"><strong>${totalBooks}</strong><span>مرجعاً معتمداً وموثقاً</span></div>
    `;

    const iconMap = { scroll: '📜', scale: '⚖️', microscope: '🔍', book: '📖' };
    const tintClasses = ['tint-emerald', 'tint-gold', 'tint-plum', 'tint-sky'];
    $('#pillarsGrid').innerHTML = pillars
      .map(
        (p, idx) => `
        <button type="button" class="pillar-card ${tintClasses[idx % tintClasses.length]} ${p.id === state.selectedPillarId ? 'active' : ''}" data-pillar="${escapeHtml(p.id)}">
          <div class="pillar-badge">${iconMap[p.icon] || '◈'}</div>
          <h4>${escapeHtml(p.title)}</h4>
          <p>${escapeHtml(p.summary)}</p>
        </button>`
      )
      .join('');

    $$('#pillarsGrid .pillar-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedPillarId = card.dataset.pillar;
        renderOverview();
      });
    });

    const activePillar = pillars.find((p) => p.id === state.selectedPillarId) || pillars[0];
    stopAllLessonAudio();
    $('#pillarDetailPanel').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <h4 style="margin:0;font-size:1.2rem;">${escapeHtml(activePillar.title)}</h4>
          <p style="margin:0.2rem 0 0;color:var(--text-muted);font-size:0.92rem;">${escapeHtml(activePillar.summary)}</p>
        </div>
        <span class="citation-tag">${activePillar.lessons.length} دروس محرّرة 🎧</span>
      </div>
      ${activePillar.lessons
        .map(
          (lesson) => `
          <article class="lesson-card">
            <h5>${escapeHtml(lesson.title)}</h5>
            <div class="lesson-audio-player" data-audio-src="./audio/${escapeHtml(lesson.id)}.mp3" aria-label="مشغل الصوت للدرس">
              <div class="audio-player-head">
                <span class="audio-player-title">🎧 استمع للدرس (بصوت شاكر)</span>
                <button type="button" class="audio-speed-btn" title="سرعة القراءة">1x</button>
              </div>
              <div class="audio-controls-row">
                <button type="button" class="audio-play-btn">▶ تشغيل</button>
                <button type="button" class="audio-skip-btn" data-skip="-10" title="رجوع 10 ثوانٍ">↺ 10ث</button>
                <button type="button" class="audio-skip-btn" data-skip="10" title="تقديم 10 ثوانٍ">10ث ↻</button>
                <div class="audio-progress-wrap">
                  <input type="range" class="audio-seek" min="0" max="100" value="0" step="0.1" aria-label="تقدم الصوت" />
                  <span class="audio-time">00:00 / 00:00</span>
                </div>
              </div>
            </div>
            <p style="margin:0 0 0.5rem;color:var(--text-muted);font-size:0.9rem;">${escapeHtml(lesson.summary)}</p>
            <ul>
              ${lesson.keyPoints.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
            </ul>
            ${
              lesson.verbatimQuote
                ? `<div class="verbatim-box">
                     <span class="verbatim-label">📜 نصّ حرفي موثّق من المصدر الأصلي:</span>
                     <p class="verbatim-text">«${escapeHtml(lesson.verbatimQuote)}»</p>
                   </div>`
                : ''
            }
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem;">
              <span class="citation-tag">📚 المصدر: ${escapeHtml(lesson.citation)}</span>
              ${
                lesson.shamelaUrl
                  ? `<a class="shamela-link" href="${escapeHtml(lesson.shamelaUrl)}" target="_blank" rel="noopener noreferrer">رابط المكتبة الشاملة ↗</a>`
                  : ''
              }
            </div>
          </article>`
        )
        .join('')}
    `;
    bindLessonAudioPlayers($('#pillarDetailPanel'));
  }

  // ---------- Inline Lesson Audio Players ----------
  const AUDIO_RATES = [1, 1.15, 1.3, 0.85];
  let activeAudioInstance = null;
  let activeAudioResetBtn = null;

  function formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function stopAllLessonAudio() {
    if (activeAudioInstance) {
      activeAudioInstance.pause();
      activeAudioInstance = null;
    }
    if (activeAudioResetBtn) {
      activeAudioResetBtn.textContent = '▶ تشغيل';
      activeAudioResetBtn = null;
    }
  }

  function bindLessonAudioPlayers(root) {
    if (!root) return;
    $$('.lesson-audio-player', root).forEach((box) => {
      const src = box.dataset.audioSrc;
      const playBtn = $('.audio-play-btn', box);
      const speedBtn = $('.audio-speed-btn', box);
      const seek = $('.audio-seek', box);
      const timeEl = $('.audio-time', box);
      let rateIdx = 0;
      let audio = null;

      const ensureAudio = () => {
        if (audio) return audio;
        audio = new Audio(src);
        audio.preload = 'metadata';
        audio.playbackRate = AUDIO_RATES[rateIdx];
        const sync = () => {
          const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
          const cur = audio.currentTime || 0;
          timeEl.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`;
          if (dur > 0) seek.value = String((cur / dur) * 100);
        };
        audio.addEventListener('loadedmetadata', sync);
        audio.addEventListener('timeupdate', sync);
        audio.addEventListener('ended', () => {
          playBtn.textContent = '▶ تشغيل';
          if (activeAudioInstance === audio) {
            activeAudioInstance = null;
            activeAudioResetBtn = null;
          }
        });
        audio.addEventListener('error', () => {
          playBtn.textContent = '⚠ غير متاح';
        });
        return audio;
      };

      playBtn.addEventListener('click', async () => {
        const a = ensureAudio();
        if (a.paused) {
          if (activeAudioInstance && activeAudioInstance !== a) {
            stopAllLessonAudio();
          }
          try {
            await a.play();
            playBtn.textContent = '⏸ إيقاف مؤقت';
            activeAudioInstance = a;
            activeAudioResetBtn = playBtn;
          } catch (_) {}
        } else {
          a.pause();
          playBtn.textContent = '▶ تشغيل';
        }
      });

      $$('.audio-skip-btn', box).forEach((btn) => {
        btn.addEventListener('click', () => {
          const a = ensureAudio();
          const delta = Number(btn.dataset.skip) || 0;
          const dur = Number.isFinite(a.duration) ? a.duration : 0;
          a.currentTime = Math.max(0, Math.min(dur || 9999, (a.currentTime || 0) + delta));
        });
      });

      speedBtn.addEventListener('click', () => {
        rateIdx = (rateIdx + 1) % AUDIO_RATES.length;
        speedBtn.textContent = `${AUDIO_RATES[rateIdx]}x`;
        if (audio) audio.playbackRate = AUDIO_RATES[rateIdx];
      });

      seek.addEventListener('input', () => {
        const a = ensureAudio();
        const dur = Number.isFinite(a.duration) ? a.duration : 0;
        if (dur > 0) a.currentTime = (Number(seek.value) / 100) * dur;
      });
    });
  }

  // ---------- VIEW 2: Interactive Sanad & Ruling Simulator ----------
  function renderSanadLab() {
    const cases = state.data.sanadLabCases;
    if (!state.selectedLabCaseId) state.selectedLabCaseId = cases[0].id;

    $('#labCaseSelector').innerHTML = cases
      .map((c) => {
        const done = state.progress.completedLabCases.includes(c.id);
        return `
          <button type="button" class="case-chip ${c.id === state.selectedLabCaseId ? 'active' : ''}" data-case="${escapeHtml(c.id)}">
            <span>${done ? '✓' : '◎'}</span>
            <span>${escapeHtml(c.title)}</span>
          </button>`;
      })
      .join('');

    $$('#labCaseSelector .case-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedLabCaseId = btn.dataset.case;
        renderSanadLab();
      });
    });

    const current = cases.find((c) => c.id === state.selectedLabCaseId) || cases[0];
    if (!state.revealedChecks[current.id]) {
      state.revealedChecks[current.id] = new Set();
    }
    const revealedSet = state.revealedChecks[current.id];
    const allRevealed = current.checks.every((chk) => revealedSet.has(chk.id));

    const statusLabel = { pass: 'سليم', warn: 'تنبيه / خفة', fail: 'خلل قادح' };

    $('#labWorkspace').innerHTML = `
      <div class="lab-grid">
        <!-- Left column: Matn & Visual Sanad Chain -->
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;gap:0.5rem;flex-wrap:wrap;">
            <h4 style="margin:0;">المتن وسلسلة الإسناد</h4>
            <span class="citation-tag">المستوى: ${escapeHtml(current.difficulty)}</span>
          </div>

          <div class="hadith-matn-box">
            <p class="hadith-matn-text">${escapeHtml(current.hadithText)}</p>
            <p class="hadith-source-note">${escapeHtml(current.sourceNote)}</p>
          </div>

          <h5 style="margin:0.5rem 0 0.4rem;font-size:0.95rem;color:var(--text-muted);">طبقات الرواة في السند (من المصنف إلى المنتهى):</h5>
          <div class="sanad-chain">
            ${current.chain
              .map(
                (node, idx) => `
                <div class="chain-node status-${escapeHtml(node.status)}">
                  <div class="chain-node-top">
                    <span class="chain-narrator">${escapeHtml(node.name)}</span>
                    <span class="chain-formula">${escapeHtml(node.formula)}</span>
                  </div>
                  <div class="chain-meta">
                    <strong>${escapeHtml(node.grade)}</strong> • ${escapeHtml(node.tabaqah)}
                  </div>
                  <div class="chain-meta" style="margin-top:0.3rem;">${escapeHtml(node.note)}</div>
                </div>
                ${idx < current.chain.length - 1 ? '<div class="chain-connector" aria-hidden="true">↓</div>' : ''}`
              )
              .join('')}
          </div>
        </div>

        <!-- Right column: 5-Condition Inspection Lab -->
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.6rem;margin-bottom:0.9rem;">
            <div>
              <h4 style="margin:0;">خطوات فحص شروط القبول الخمسة</h4>
              <p style="margin:0.15rem 0 0;font-size:0.85rem;color:var(--text-muted);">اضغط على «افحص الشرط» لكل معيار ليكتمل الحكم العلمي.</p>
            </div>
            <div style="display:flex;gap:0.45rem;">
              <button type="button" class="btn btn-teal" id="revealAllChecksBtn" style="padding:0.45rem 0.85rem;font-size:0.84rem;">فحص الكل</button>
              <button type="button" class="btn btn-outline" id="resetLabCaseBtn" style="padding:0.45rem 0.85rem;font-size:0.84rem;">إعادة</button>
            </div>
          </div>

          <div class="checks-list">
            ${current.checks
              .map((chk, idx) => {
                const isRevealed = revealedSet.has(chk.id);
                return `
                  <div class="check-item ${isRevealed ? `revealed res-${escapeHtml(chk.result)}` : ''}">
                    <div class="check-header">
                      <div>
                        <span class="check-title">${idx + 1}. ${escapeHtml(chk.label)}</span>
                        <p class="check-question">${escapeHtml(chk.question)}</p>
                      </div>
                      ${
                        isRevealed
                          ? `<span class="verdict-badge ${chk.result === 'pass' ? 'sahih' : chk.result === 'warn' ? 'hasan' : 'daif'}" style="margin:0;">${statusLabel[chk.result]}</span>`
                          : `<button type="button" class="btn btn-outline inspect-check-btn" data-check-id="${escapeHtml(chk.id)}" style="padding:0.38rem 0.75rem;font-size:0.82rem;white-space:nowrap;">افحص الشرط</button>`
                      }
                    </div>
                    ${isRevealed ? `<p class="check-result-detail">${escapeHtml(chk.detail)}</p>` : ''}
                  </div>`;
              })
              .join('')}
          </div>

          ${
            allRevealed
              ? `
                <div class="verdict-box ${escapeHtml(current.verdict.badgeType)}">
                  <span class="verdict-badge ${escapeHtml(current.verdict.badgeType)}">الحكم العلمي النهائي</span>
                  <h4 style="margin:0 0 0.45rem;font-size:1.18rem;">${escapeHtml(current.verdict.ruling)}</h4>
                  <p style="margin:0 0 0.7rem;font-size:0.93rem;">${escapeHtml(current.verdict.explanation)}</p>
                  <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
                    ${current.verdict.citations.map((c) => `<span class="citation-tag">📚 ${escapeHtml(c)}</span>`).join('')}
                  </div>
                </div>`
              : `
                <div class="verdict-box" style="text-align:center;color:var(--text-muted);background:var(--bg-subtle);">
                  أتمّ فحص الشروط الخمسة (${revealedSet.size} / ${current.checks.length}) لعرض الحكم النهائي الموثق.
                </div>`
          }
        </div>
      </div>
    `;

    $$('.inspect-check-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        revealedSet.add(btn.dataset.checkId);
        markLabIfDone(current, revealedSet);
        renderSanadLab();
      });
    });

    $('#revealAllChecksBtn')?.addEventListener('click', () => {
      current.checks.forEach((chk) => revealedSet.add(chk.id));
      markLabIfDone(current, revealedSet);
      renderSanadLab();
    });

    $('#resetLabCaseBtn')?.addEventListener('click', () => {
      revealedSet.clear();
      renderSanadLab();
    });
  }

  function markLabIfDone(labCase, revealedSet) {
    if (labCase.checks.every((c) => revealedSet.has(c.id))) {
      if (!state.progress.completedLabCases.includes(labCase.id)) {
        state.progress.completedLabCases.push(labCase.id);
        saveProgress();
      }
    }
  }

  // ---------- VIEW 3: Classification & Defect Explorer + Decision Tree ----------
  function renderExplorer() {
    const items = state.data.comparisons;
    const categories = ['الكل', ...new Set(items.map((i) => i.category))];

    $('#comparisonFilters').innerHTML = categories
      .map(
        (cat) => `
        <button type="button" class="case-chip ${cat === state.comparisonFilter ? 'active' : ''}" data-cat="${escapeHtml(cat)}">
          ${escapeHtml(cat)}
        </button>`
      )
      .join('');

    $$('#comparisonFilters .case-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.comparisonFilter = btn.dataset.cat;
        renderExplorer();
      });
    });

    const filtered =
      state.comparisonFilter === 'الكل'
        ? items
        : items.filter((i) => i.category === state.comparisonFilter);

    $('#comparisonsList').innerHTML = filtered
      .map(
        (cmp) => `
        <article class="comparison-card">
          <div class="comparison-head">
            <h4 style="margin:0;font-size:1.12rem;">${escapeHtml(cmp.title)}</h4>
            <span class="citation-tag">${escapeHtml(cmp.category)}</span>
          </div>
          <div class="comparison-grid">
            <div class="cmp-side">
              <h5>${escapeHtml(cmp.left.term)}</h5>
              <p><strong>التعريف:</strong> ${escapeHtml(cmp.left.definition)}</p>
              <p><strong>السبب / المدار:</strong> ${escapeHtml(cmp.left.cause)}</p>
              <p><strong>الحكم:</strong> ${escapeHtml(cmp.left.ruling)}</p>
              <p><strong>مثال:</strong> ${escapeHtml(cmp.left.example)}</p>
            </div>
            <div class="cmp-side">
              <h5>${escapeHtml(cmp.right.term)}</h5>
              <p><strong>التعريف:</strong> ${escapeHtml(cmp.right.definition)}</p>
              <p><strong>السبب / المدار:</strong> ${escapeHtml(cmp.right.cause)}</p>
              <p><strong>الحكم:</strong> ${escapeHtml(cmp.right.ruling)}</p>
              <p><strong>مثال:</strong> ${escapeHtml(cmp.right.example)}</p>
            </div>
          </div>
          <div class="key-diff-banner">
            <strong>الفارق الدقيق:</strong> ${escapeHtml(cmp.keyDifference)}
          </div>
          <span class="citation-tag" style="margin-top:0.7rem;">📚 ${escapeHtml(cmp.citation)}</span>
        </article>`
      )
      .join('');

    renderDecisionTree();
  }

  function renderDecisionTree() {
    const tree = state.data.decisionTree;
    if (!state.treeCurrentNode) state.treeCurrentNode = tree.startNode;
    const node = tree.nodes[state.treeCurrentNode];

    const crumbsHtml = state.treePath
      .map((step, i) => `<span class="crumb">${i + 1}. ${escapeHtml(step.answerLabel)}</span>`)
      .join('');

    if (node.isResult) {
      $('#decisionTreeContainer').innerHTML = `
        <div class="tree-breadcrumb">${crumbsHtml}</div>
        <div class="verdict-box ${escapeHtml(node.badge)}" style="margin-top:0;">
          <span class="verdict-badge ${escapeHtml(node.badge)}">نتيجة التصنيف</span>
          <h4 style="margin:0 0 0.5rem;font-size:1.35rem;">${escapeHtml(node.title)}</h4>
          <p style="margin:0 0 0.75rem;">${escapeHtml(node.description)}</p>
          <span class="citation-tag">📚 ${escapeHtml(node.citation)}</span>
        </div>
        <div class="tree-actions">
          <button type="button" class="btn btn-teal" id="treeResetBtn">ابدأ تصنيفاً جديداً</button>
          <button type="button" class="btn btn-outline" id="treeBackBtn">الرجوع خطوة</button>
        </div>
      `;
    } else {
      $('#decisionTreeContainer').innerHTML = `
        <div class="tree-breadcrumb">
          <span class="crumb">الخطوة ${state.treePath.length + 1}</span>
          ${crumbsHtml}
        </div>
        <h4 class="tree-question">${escapeHtml(node.question)}</h4>
        <p style="margin:0;color:var(--text-muted);font-size:0.92rem;">💡 ${escapeHtml(node.hint)}</p>
        <div class="tree-actions">
          <button type="button" class="btn btn-teal" id="treeYesBtn">نعم</button>
          <button type="button" class="btn btn-outline" id="treeNoBtn">لا</button>
          ${state.treePath.length > 0 ? '<button type="button" class="btn btn-outline" id="treeBackBtn">رجوع</button>' : ''}
          ${state.treePath.length > 0 ? '<button type="button" class="btn btn-outline" id="treeResetBtn">إعادة من البداية</button>' : ''}
        </div>
      `;
    }

    $('#treeYesBtn')?.addEventListener('click', () => {
      state.treePath.push({ nodeId: state.treeCurrentNode, answerLabel: 'نعم' });
      state.treeCurrentNode = node.yes;
      renderDecisionTree();
    });

    $('#treeNoBtn')?.addEventListener('click', () => {
      state.treePath.push({ nodeId: state.treeCurrentNode, answerLabel: 'لا' });
      state.treeCurrentNode = node.no;
      renderDecisionTree();
    });

    $('#treeBackBtn')?.addEventListener('click', () => {
      const prev = state.treePath.pop();
      if (prev) state.treeCurrentNode = prev.nodeId;
      renderDecisionTree();
    });

    $('#treeResetBtn')?.addEventListener('click', () => {
      state.treePath = [];
      state.treeCurrentNode = tree.startNode;
      renderDecisionTree();
    });
  }

  // ---------- VIEW 4: Jarh & Ta'dil + Ilal & Fiqh ----------
  function renderJarhAndIlal() {
    const { tadilRanks, jarhRanks, weighingRules, sampleBiographies } = state.data.jarhTadil;
    const { ilalSpotlights, mukhtalifSteps } = state.data.ilalAndFiqh;

    $('#jarhRanksPane').innerHTML = `
      <div class="ranks-grid">
        <div class="card">
          <h4 style="margin:0 0 0.85rem;color:var(--sahih);">مراتب التعديل الست (من الأعلى للأدنى)</h4>
          ${tadilRanks
            .map(
              (r) => `
              <div class="rank-item">
                <div><span class="rank-num tadil">${r.rank}</span><strong>${escapeHtml(r.level)}</strong></div>
                <p style="margin:0.35rem 0 0.2rem;font-size:0.9rem;"><strong>الألفاظ:</strong> ${escapeHtml(r.terms)}</p>
                <p style="margin:0;font-size:0.84rem;color:var(--text-muted);">${escapeHtml(r.ruling)}</p>
              </div>`
            )
            .join('')}
        </div>
        <div class="card">
          <h4 style="margin:0 0 0.85rem;color:var(--daif);">مراتب التجريح الست (من الأخف للأشد)</h4>
          ${jarhRanks
            .map(
              (r) => `
              <div class="rank-item">
                <div><span class="rank-num jarh">${r.rank}</span><strong>${escapeHtml(r.level)}</strong></div>
                <p style="margin:0.35rem 0 0.2rem;font-size:0.9rem;"><strong>الألفاظ:</strong> ${escapeHtml(r.terms)}</p>
                <p style="margin:0;font-size:0.84rem;color:var(--text-muted);">${escapeHtml(r.ruling)}</p>
              </div>`
            )
            .join('')}
        </div>
      </div>
    `;

    $('#jarhBioPane').innerHTML = `
      <div class="card" style="margin-bottom:1.25rem;">
        <h4 style="margin:0 0 0.85rem;">قواعد الموازنة والترجيح عند تعارض أقوال النقاد</h4>
        <div class="pillars-grid" style="margin-bottom:0;">
          ${weighingRules
            .map(
              (rule) => `
              <div class="lesson-card" style="margin-top:0;">
                <h5>${escapeHtml(rule.title)}</h5>
                <p style="margin:0;font-size:0.89rem;color:var(--text-muted);">${escapeHtml(rule.detail)}</p>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="ranks-grid">
        ${sampleBiographies
          .map(
            (bio) => `
            <article class="card">
              <h4 style="margin:0 0 0.2rem;">${escapeHtml(bio.name)}</h4>
              <p style="margin:0 0 0.65rem;font-size:0.84rem;color:var(--text-muted);">${escapeHtml(bio.era)} • ${escapeHtml(bio.tabaqah)}</p>
              <span class="citation-tag" style="margin-top:0;margin-bottom:0.75rem;">الرتبة: ${escapeHtml(bio.rank)}</span>
              <p style="margin:0.35rem 0 0.2rem;font-size:0.86rem;"><strong>أبرز الشيوخ:</strong></p>
              <div class="tag-list">${bio.teachers.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}</div>
              <p style="margin:0.75rem 0 0.2rem;font-size:0.86rem;"><strong>أبرز التلاميذ:</strong></p>
              <div class="tag-list">${bio.students.map((s) => `<span class="tag-chip">${escapeHtml(s)}</span>`).join('')}</div>
              <p style="margin:0.85rem 0 0;font-size:0.89rem;background:var(--bg-subtle);padding:0.7rem 0.9rem;border-radius:10px;">
                ${escapeHtml(bio.scholarVerdict)}
              </p>
            </article>`
          )
          .join('')}
      </div>
    `;

    $('#jarhIlalFiqhPane').innerHTML = `
      <div class="card" style="margin-bottom:1.25rem;">
        <h4 style="margin:0 0 0.85rem;">نماذج تطبيقية في كشف العلل الخفية</h4>
        <div class="pillars-grid" style="margin-bottom:0;">
          ${ilalSpotlights
            .map(
              (item) => `
              <div class="lesson-card" style="margin-top:0;">
                <h5>${escapeHtml(item.title)}</h5>
                <p style="margin:0.35rem 0;font-size:0.88rem;"><strong>صورة العلة:</strong> ${escapeHtml(item.symptom)}</p>
                <p style="margin:0.35rem 0;font-size:0.88rem;color:var(--text-muted);"><strong>منهج الكشف:</strong> ${escapeHtml(item.method)}</p>
                <span class="citation-tag">📚 ${escapeHtml(item.citation)}</span>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <h4 style="margin:0 0 0.85rem;">منهج دفع التعارض الظاهري (مختلف الحديث وفقهه)</h4>
        ${mukhtalifSteps
          .map(
            (st) => `
            <div class="lesson-card">
              <h5>${st.step}. ${escapeHtml(st.name)}</h5>
              <p style="margin:0.25rem 0;font-size:0.9rem;">${escapeHtml(st.desc)}</p>
              <p style="margin:0.35rem 0 0;font-size:0.87rem;color:var(--text-muted);"><strong>مثال تطبيقي:</strong> ${escapeHtml(st.example)}</p>
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  // ---------- VIEW 5: Interactive Quizzes & Flashcards ----------
  function renderPractice() {
    renderQuiz();
    renderFlashcards();
  }

  function renderQuiz() {
    const quizzes = state.data.quizzes;
    const q = quizzes[state.quizIndex];
    const selected = state.quizAnswered[q.id];
    const isAnswered = selected !== undefined;
    const score = state.progress.correctQuizzes.length;

    $('#practiceQuizPane').innerHTML = `
      <div class="quiz-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.85rem;">
          <span class="citation-tag" style="margin:0;">سؤال ${state.quizIndex + 1} من ${quizzes.length} • ${escapeHtml(q.pillar)}</span>
          <span style="font-size:0.88rem;font-weight:600;color:var(--primary);">الإجابات الصحيحة المحفوظة: ${score} / ${quizzes.length}</span>
        </div>

        <div class="quiz-scenario">
          <strong>الحالة التطبيقية:</strong> ${escapeHtml(q.scenario)}
        </div>

        <h4 style="margin:0 0 0.5rem;font-size:1.1rem;">${escapeHtml(q.question)}</h4>

        <div class="quiz-options">
          ${q.options
            .map((opt, idx) => {
              let cls = 'quiz-option';
              if (isAnswered) {
                if (idx === q.correctIndex) cls += ' correct';
                else if (idx === selected) cls += ' wrong';
              }
              return `<button type="button" class="${cls}" data-opt="${idx}" ${isAnswered ? 'disabled' : ''}>${escapeHtml(opt)}</button>`;
            })
            .join('')}
        </div>

        ${
          isAnswered
            ? `
              <div class="verdict-box ${selected === q.correctIndex ? 'sahih' : 'daif'}" style="margin-top:1rem;">
                <strong>${selected === q.correctIndex ? '✓ إجابة صحيحة ودقيقة!' : '✗ إجابة غير دقيقة — إليك التعليل العلمي:'}</strong>
                <p style="margin:0.4rem 0 0.55rem;font-size:0.92rem;">${escapeHtml(q.explanation)}</p>
                <span class="citation-tag">📚 ${escapeHtml(q.citation)}</span>
              </div>`
            : ''
        }

        <div class="flashcard-controls">
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="btn btn-outline" id="quizPrevBtn" ${state.quizIndex === 0 ? 'disabled' : ''}>السابق</button>
            <button type="button" class="btn btn-teal" id="quizNextBtn" ${state.quizIndex === quizzes.length - 1 ? 'disabled' : ''}>التالي</button>
          </div>
          <button type="button" class="btn btn-outline" id="quizResetBtn">إعادة المحاولة</button>
        </div>
      </div>
    `;

    $$('#practiceQuizPane .quiz-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.opt);
        state.quizAnswered[q.id] = idx;
        if (idx === q.correctIndex && !state.progress.correctQuizzes.includes(q.id)) {
          state.progress.correctQuizzes.push(q.id);
          saveProgress();
        }
        renderQuiz();
      });
    });

    $('#quizPrevBtn')?.addEventListener('click', () => {
      if (state.quizIndex > 0) {
        state.quizIndex--;
        renderQuiz();
      }
    });

    $('#quizNextBtn')?.addEventListener('click', () => {
      if (state.quizIndex < quizzes.length - 1) {
        state.quizIndex++;
        renderQuiz();
      }
    });

    $('#quizResetBtn')?.addEventListener('click', () => {
      state.quizAnswered = {};
      state.quizIndex = 0;
      renderQuiz();
    });
  }

  function renderFlashcards() {
    const cards = state.data.flashcards;
    const card = cards[state.flashcardIndex];
    const isMastered = state.progress.masteredFlashcards.includes(card.id);

    $('#practiceFlashcardsPane').innerHTML = `
      <div class="flashcard-stage">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.85rem;">
          <span class="citation-tag" style="margin:0;">بطاقة ${state.flashcardIndex + 1} من ${cards.length} • ${escapeHtml(card.pillar)}</span>
          <span style="font-size:0.88rem;color:var(--primary);font-weight:600;">المُتقَنة: ${state.progress.masteredFlashcards.length} / ${cards.length}</span>
        </div>

        <div class="flashcard" id="flashcardBox" role="button" tabindex="0" aria-label="اضغط لقلب البطاقة">
          <span class="flashcard-face-label">
            ${state.flashcardFlipped ? 'الإجابة العلمية الموثقة (اضغط للعودة للسؤال)' : 'السؤال (اضغط لقلب البطاقة وإظهار الإجابة)'}
          </span>
          <p class="flashcard-text">${escapeHtml(state.flashcardFlipped ? card.back : card.front)}</p>
          ${state.flashcardFlipped ? `<span class="citation-tag" style="align-self:flex-start;margin-top:1rem;">📚 ${escapeHtml(card.citation)}</span>` : ''}
        </div>

        <div class="flashcard-controls">
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="btn btn-outline" id="fcPrevBtn">السابقة</button>
            <button type="button" class="btn btn-teal" id="fcFlipBtn">${state.flashcardFlipped ? 'إظهار السؤال' : 'إظهار الإجابة'}</button>
            <button type="button" class="btn btn-outline" id="fcNextBtn">التالية</button>
          </div>
          <button type="button" class="btn ${isMastered ? 'btn-primary' : 'btn-outline'}" id="fcMasterBtn">
            ${isMastered ? '✓ أتقنت هذه البطاقة' : 'تحديد كمُتقَنة'}
          </button>
        </div>
      </div>
    `;

    const toggleFlip = () => {
      state.flashcardFlipped = !state.flashcardFlipped;
      renderFlashcards();
    };

    $('#flashcardBox')?.addEventListener('click', toggleFlip);
    $('#flashcardBox')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleFlip();
      }
    });
    $('#fcFlipBtn')?.addEventListener('click', toggleFlip);

    $('#fcPrevBtn')?.addEventListener('click', () => {
      state.flashcardIndex = (state.flashcardIndex - 1 + cards.length) % cards.length;
      state.flashcardFlipped = false;
      renderFlashcards();
    });

    $('#fcNextBtn')?.addEventListener('click', () => {
      state.flashcardIndex = (state.flashcardIndex + 1) % cards.length;
      state.flashcardFlipped = false;
      renderFlashcards();
    });

    $('#fcMasterBtn')?.addEventListener('click', () => {
      const idx = state.progress.masteredFlashcards.indexOf(card.id);
      if (idx >= 0) state.progress.masteredFlashcards.splice(idx, 1);
      else state.progress.masteredFlashcards.push(card.id);
      saveProgress();
      renderFlashcards();
    });
  }

  // ---------- VIEW 6: Authoritative References ----------
  function renderReferences() {
    const query = state.refSearchQuery.trim().toLowerCase();
    const groups = state.data.references
      .map((g) => ({
        ...g,
        books: g.books.filter(
          (b) =>
            !query ||
            b.title.toLowerCase().includes(query) ||
            b.author.toLowerCase().includes(query) ||
            b.role.toLowerCase().includes(query) ||
            g.category.toLowerCase().includes(query)
        )
      }))
      .filter((g) => g.books.length > 0);

    if (groups.length === 0) {
      $('#referencesGrid').innerHTML = `<div class="card"><p style="margin:0;color:var(--text-muted);">لا توجد نتائج مطابقة للبحث «${escapeHtml(state.refSearchQuery)}».</p></div>`;
      return;
    }

    const refTints = ['tint-emerald', 'tint-gold', 'tint-plum', 'tint-sky'];
    $('#referencesGrid').innerHTML = groups
      .map(
        (g, idx) => `
        <section class="card ${refTints[idx % refTints.length]}">
          <h4 style="margin:0 0 0.75rem;">${escapeHtml(g.category)}</h4>
          ${g.books
            .map(
              (b) => `
              <div class="ref-book">
                <strong>${escapeHtml(b.title)}</strong>
                <span class="author">${escapeHtml(b.author)}</span>
                <p>${escapeHtml(b.role)}</p>
                ${
                  b.shamelaUrl
                    ? `<a class="shamela-link" href="${escapeHtml(b.shamelaUrl)}" target="_blank" rel="noopener noreferrer">📖 تصفّح الكتاب في المكتبة الشاملة (رقم ${escapeHtml(b.shamelaId)}) ↗</a>`
                    : ''
                }
              </div>`
            )
            .join('')}
        </section>`
      )
      .join('');
  }

  // ---------- Bootstrap ----------
  async function init() {
    initTheme();
    initPWA();
    loadProgress();
    initNavigation();

    $('#refSearchInput')?.addEventListener('input', (e) => {
      state.refSearchQuery = e.target.value;
      renderReferences();
    });

    try {
      const res = await fetch('./data/hadith-sciences.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();

      $('#loadingState').hidden = true;
      updateHeaderProgress();
      renderOverview();
      renderSanadLab();
      renderExplorer();
      renderJarhAndIlal();
      renderPractice();
      renderReferences();
      renderSettingsSources();
      switchView('overview');
    } catch (err) {
      $('#loadingState').innerHTML = `
        <p style="color:var(--daif);font-weight:600;">تعذر تحميل ملف البيانات العلمية (data/hadith-sciences.json).</p>
        <p style="font-size:0.88rem;">يرجى فتح التطبيق عبر خادم محلي أو GitHub Pages لتفعيل التحميل وخدمة PWA.</p>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
