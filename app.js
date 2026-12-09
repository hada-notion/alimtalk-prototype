/*
 * 학습 알림톡 미리보기 시제품
 * - 실제 발송 기능 없음, 서버 연결 없음
 * - 모든 데이터는 이 브라우저의 localStorage에만 저장
 */
(() => {
  'use strict';

  /* ================= 기본 값 ================= */
  const PREFIX = 'alimtalkProto.v1.';
  const KEY = {
    students: PREFIX + 'students',
    records: PREFIX + 'records',
    templates: PREFIX + 'templates',
    settings: PREFIX + 'settings',
  };

  const DEFAULT_SETTINGS = { academy: '하다 수학학원', phone: '010-1111-2222' };

  const DEFAULT_TEMPLATES = [
    {
      id: 'tpl-study',
      name: '오늘의 학습 알림 (기본)',
      sub: '#{학원명}',
      title: '오늘의 학습 알림',
      body:
        '안녕하세요, #{학생명} 학부모님.\n#{학원명}입니다.\n\n' +
        '#{수업일} 수업 내용을 안내드립니다.\n\n' +
        '📘 학습현황\n#{학습현황}\n\n' +
        '📝 과제\n#{과제}\n\n' +
        '✅ 테스트\n#{테스트}\n\n' +
        '💬 특이사항\n#{특이사항}\n\n' +
        '📞 문의전화 : #{문의전화}',
    },
    {
      id: 'tpl-test',
      name: '테스트 결과 안내 (추가 변수 예시)',
      sub: '#{학원명}',
      title: '#{학생명} 학생 테스트 결과',
      body:
        '안녕하세요, #{학원명}입니다.\n\n' +
        '#{수업일} 실시한 테스트 결과를 알려드립니다.\n\n' +
        '✅ 테스트 : #{테스트}\n' +
        '🎯 보충할 부분 : #{보충단원}\n' +
        '📅 다음 수업일 : #{다음수업일}\n\n' +
        '📞 문의전화 : #{문의전화}',
    },
    {
      id: 'tpl-consult',
      name: '상담접수 안내',
      sub: '#{학원명}',
      title: '상담이 접수되었습니다',
      body:
        '안녕하세요\n#{학원명}입니다\n\n' +
        '상담신청 해주셔서 감사합니다\n\n' +
        '📅 상담일시 : #{상담일}\n' +
        '📌 장소 : 서울시 구로구 .....\n\n' +
        '💬 안내사항 : \n#{안내사항}\n' +
        '📞 문의전화\n#{문의전화}',
    },
  ];

  // [변수명, 값을 가져오는 곳]
  const BUILTIN_INFO = [
    ['학생명', '기록 작성 › 학생 선택'],
    ['학년', '학생 등록 시 고른 학년'],
    ['수업일', '기록 작성 › 수업일 (예: 2026년 12월 9일(수))'],
    ['학습현황', '기록 작성 › 학습현황'],
    ['과제', '기록 작성 › 과제'],
    ['테스트', '기록 작성 › 테스트'],
    ['특이사항', '기록 작성 › 특이사항'],
    ['학원명', '템플릿 탭 › 학원 정보'],
    ['문의전화', '템플릿 탭 › 학원 정보'],
  ];
  const BUILTIN = new Set(BUILTIN_INFO.map((r) => r[0]));
  const FIELD_VARS = { 학습현황: 'fStatus', 과제: 'fHomework', 테스트: 'fTest', 특이사항: 'fNote' };
  const BODY_LIMIT = 1000; // 카카오 알림톡 본문 최대 글자 수(참고용)

  /* ================= 유틸 ================= */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, '0');
  const DOW = '일월화수목금토';

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function parseDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function formatKDate(str) {
    const d = parseDate(str);
    if (!d) return '';
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일(${DOW[d.getDay()]})`;
  }
  function formatChatDate(str) {
    const d = parseDate(str) || new Date();
    return `${d.getFullYear()}년 ${pad(d.getMonth() + 1)}월 ${pad(d.getDate())}일`;
  }
  function nowTime() {
    const d = new Date();
    const h = d.getHours();
    return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())}`;
  }
  function formatSavedAt(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // 안전한 DOM 생성 (사용자 입력은 항상 textContent로 넣음)
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = h('textarea', { style: 'position:fixed;opacity:0' });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (_) { /* 무시 */ }
      ta.remove();
    }
    toast('문구를 복사했습니다. (발송된 것은 아닙니다)');
  }

  /* ================= 저장소 (브라우저 localStorage) ================= */
  let storageOK = (() => {
    try {
      const k = PREFIX + '__test';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  })();

  function load(key, fallback) {
    if (!storageOK) return clone(fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? clone(fallback) : JSON.parse(raw);
    } catch (e) {
      return clone(fallback);
    }
  }
  function save(key, value) {
    if (!storageOK) return false;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      storageOK = false;
      $('#storageError').hidden = false;
      toast('브라우저 저장 공간에 쓰지 못했습니다.');
      return false;
    }
  }

  let students = load(KEY.students, []);
  let records = load(KEY.records, []);
  let templates = load(KEY.templates, DEFAULT_TEMPLATES);
  let settings = Object.assign({}, DEFAULT_SETTINGS, load(KEY.settings, {}));
  if (!Array.isArray(students)) students = [];
  if (!Array.isArray(records)) records = [];
  if (!Array.isArray(templates) || !templates.length) templates = clone(DEFAULT_TEMPLATES);

  const saveStudents = () => save(KEY.students, students);
  const saveRecords = () => save(KEY.records, records);
  const saveTemplates = () => save(KEY.templates, templates);
  const saveSettings = () => save(KEY.settings, settings);

  /* ================= 템플릿 해석 ================= */
  const VAR_RE = /#\{([^{}\n]{1,30})\}/g;

  function extractVars(tpl) {
    const found = [];
    for (const text of [tpl.sub, tpl.title, tpl.body]) {
      for (const m of String(text || '').matchAll(VAR_RE)) {
        const name = m[1].trim();
        if (name && !found.includes(name)) found.push(name);
      }
    }
    return found;
  }

  // 문장을 [일반글자 / 채워진 변수 / 비어 있는 변수] 조각으로 나눔
  function splitParts(text, values) {
    const s = String(text || '');
    const parts = [];
    let last = 0;
    s.replace(VAR_RE, (match, rawName, offset) => {
      if (offset > last) parts.push({ t: 'text', v: s.slice(last, offset) });
      const name = rawName.trim();
      const val = values[name];
      parts.push(val ? { t: 'var', n: name, v: val } : { t: 'miss', n: name, v: match });
      last = offset + match.length;
      return match;
    });
    if (last < s.length) parts.push({ t: 'text', v: s.slice(last) });
    return parts;
  }
  const fillPlain = (text, values) => splitParts(text, values).map((p) => p.v).join('');

  function composePlain(tpl, values) {
    const head = [fillPlain(tpl.sub, values), fillPlain(tpl.title, values)].filter(Boolean).join('\n');
    const body = fillPlain(tpl.body, values);
    return (head ? head + '\n\n' : '') + body;
  }

  /* ================= 기록 작성 화면 ================= */
  let editingId = null;
  let extra = {}; // 템플릿 추가 변수 값

  const field = (id) => $('#' + id).value.trim();

  function currentStudent() {
    return students.find((s) => s.id === $('#fStudent').value) || null;
  }
  function currentTpl() {
    return templates.find((t) => t.id === $('#fTemplate').value) || templates[0];
  }

  function currentValues() {
    const st = currentStudent();
    const v = {
      학생명: st ? st.name : '',
      학년: st ? st.grade || '' : '',
      수업일: formatKDate($('#fDate').value),
      학습현황: field('fStatus'),
      과제: field('fHomework'),
      테스트: field('fTest'),
      특이사항: field('fNote'),
      학원명: (settings.academy || '').trim(),
      문의전화: (settings.phone || '').trim(),
    };
    for (const [k, x] of Object.entries(extra)) {
      if (!BUILTIN.has(k)) v[k] = String(x || '').trim();
    }
    return v;
  }

  function paint(el, text, values) {
    el.replaceChildren(
      ...splitParts(text, values).map((p) =>
        p.t === 'text'
          ? document.createTextNode(p.v)
          : h('span', { class: p.t === 'var' ? 'v-fill' : 'v-miss', title: `#{${p.n}}` }, p.v)
      )
    );
    el.hidden = !text;
  }

  function renderPreview() {
    const tpl = currentTpl();
    const values = currentValues();
    $('#pvDate').textContent = formatChatDate($('#fDate').value);
    $('#pvChannel').textContent = settings.academy || '채널명';
    $('#pvTime').textContent = nowTime();
    if (!tpl) return;

    paint($('#pvSub'), tpl.sub, values);
    paint($('#pvTitle'), tpl.title, values);
    paint($('#pvBody'), tpl.body, values);
    $('#pvEmph').hidden = !(tpl.sub || tpl.title);

    const vars = extractVars(tpl);
    const missing = vars.filter((n) => !values[n]);
    const len = fillPlain(tpl.body, values).length;
    const count = $('#pvCount');
    count.textContent = `본문 ${len.toLocaleString()} / ${BODY_LIMIT.toLocaleString()}자`;
    count.className = len > BODY_LIMIT ? 'meta-bad' : '';
    const miss = $('#pvMissing');
    if (missing.length) {
      miss.textContent = `비어 있는 변수 ${missing.length}개: ${missing.map((n) => `#{${n}}`).join(', ')}`;
      miss.className = 'meta-bad';
    } else {
      miss.textContent = '✓ 모든 변수가 채워졌습니다';
      miss.className = 'meta-ok';
    }

    // 이 템플릿에서 쓰지 않는 기본 입력칸은 흐리게
    for (const name of Object.keys(FIELD_VARS)) {
      const box = document.querySelector(`.field[data-var="${name}"]`);
      if (box) box.classList.toggle('unused', !vars.includes(name));
    }
  }

  function renderExtraFields() {
    const tpl = currentTpl();
    const names = tpl ? extractVars(tpl).filter((n) => !BUILTIN.has(n)) : [];
    const wrap = $('#extraFields');
    wrap.replaceChildren(
      ...names.map((name) => {
        const ta = h('textarea', { rows: '2', placeholder: `#{${name}}에 들어갈 내용` });
        ta.value = extra[name] || '';
        ta.addEventListener('input', () => {
          extra[name] = ta.value;
          renderPreview();
        });
        return h('label', { class: 'field' }, h('span', { class: 'label' }, name + ' ', h('code', {}, `#{${name}}`)), ta);
      })
    );
    $('#extraWrap').hidden = names.length === 0;
  }

  function renderStudentSelects() {
    const sel = $('#fStudent');
    const prev = sel.value;
    sel.replaceChildren(
      h('option', { value: '' }, students.length ? '학생을 선택하세요' : '등록된 학생 없음'),
      ...students.map((s) => h('option', { value: s.id }, s.name + (s.grade ? ` (${s.grade})` : '')))
    );
    if (students.some((s) => s.id === prev)) sel.value = prev;
    else if (students.length === 1) sel.value = students[0].id;
    $('#noStudentHint').hidden = students.length > 0;

    const fs = $('#filterStudent');
    const fprev = fs.value;
    const recNames = new Map();
    records.forEach((r) => recNames.set(r.studentId, r.studentName));
    students.forEach((s) => recNames.set(s.id, s.name));
    fs.replaceChildren(
      h('option', { value: '' }, '전체 학생'),
      ...[...recNames].map(([id, name]) => h('option', { value: id }, name))
    );
    if (recNames.has(fprev)) fs.value = fprev;

    $('#studentCount').textContent = students.length;
  }

  function renderTemplateSelect() {
    const sel = $('#fTemplate');
    const prev = sel.value;
    sel.replaceChildren(...templates.map((t) => h('option', { value: t.id }, t.name || '(이름 없음)')));
    if (templates.some((t) => t.id === prev)) sel.value = prev;
  }

  function setEditing(rec) {
    editingId = rec ? rec.id : null;
    $('#editBanner').hidden = !rec;
    $('#btnSave').textContent = rec ? '수정 내용 저장 (이 브라우저)' : '이 브라우저에 기록 저장';
    if (rec) $('#editBannerText').textContent = `수정 중: ${formatKDate(rec.date)} · ${rec.studentName}`;
  }

  function clearContent() {
    ['fStatus', 'fHomework', 'fTest', 'fNote'].forEach((id) => ($('#' + id).value = ''));
    extra = {};
    renderExtraFields();
    renderPreview();
  }

  function onSaveRecord(e) {
    e.preventDefault();
    const st = currentStudent();
    const date = $('#fDate').value;
    if (!st) { toast('학생을 선택하세요.'); $('#fStudent').focus(); return; }
    if (!date) { toast('수업일을 입력하세요.'); $('#fDate').focus(); return; }

    const tpl = currentTpl();
    const values = currentValues();
    const vars = extractVars(tpl);
    const missing = vars.filter((n) => !values[n]);
    if (missing.length &&
        !confirm(`비어 있는 변수가 ${missing.length}개 있습니다.\n(${missing.map((n) => `#{${n}}`).join(', ')})\n\n그래도 저장할까요?`)) return;

    if (!editingId) {
      const dup = records.find((r) => r.studentId === st.id && r.date === date);
      if (dup && !confirm(`${st.name} 학생의 ${formatKDate(date)} 기록이 이미 있습니다.\n새 기록으로 하나 더 저장할까요?`)) return;
    }

    const extraUsed = {};
    vars.filter((n) => !BUILTIN.has(n)).forEach((n) => (extraUsed[n] = values[n] || ''));

    const now = new Date().toISOString();
    const rec = {
      id: editingId || uid(),
      studentId: st.id,
      studentName: st.name,
      date,
      templateId: tpl.id,
      templateName: tpl.name,
      fields: {
        status: $('#fStatus').value,
        homework: $('#fHomework').value,
        test: $('#fTest').value,
        note: $('#fNote').value,
      },
      extra: extraUsed,
      text: composePlain(tpl, values),
      createdAt: now,
      savedAt: now,
    };

    if (editingId) {
      const i = records.findIndex((r) => r.id === editingId);
      if (i >= 0) {
        rec.createdAt = records[i].createdAt || records[i].savedAt;
        records[i] = rec;
      } else records.push(rec);
    } else records.push(rec);

    const wasEditing = !!editingId;
    saveRecords();
    setEditing(null);
    renderRecords();
    renderStudentSelects();
    toast(wasEditing ? '기록을 수정했습니다. (이 브라우저에 저장)' : '기록을 저장했습니다. (이 브라우저에 저장)');
  }

  function loadRecordToForm(id) {
    const r = records.find((x) => x.id === id);
    if (!r) return;
    const stExists = students.some((s) => s.id === r.studentId);
    $('#fStudent').value = stExists ? r.studentId : '';
    $('#fDate').value = r.date;
    if (templates.some((t) => t.id === r.templateId)) {
      $('#fTemplate').value = r.templateId;
    } else {
      $('#fTemplate').value = templates[0].id;
      toast('기록에 쓰인 템플릿이 삭제되어 첫 번째 템플릿으로 바꿨습니다.');
    }
    $('#fStatus').value = r.fields.status || '';
    $('#fHomework').value = r.fields.homework || '';
    $('#fTest').value = r.fields.test || '';
    $('#fNote').value = r.fields.note || '';
    extra = Object.assign({}, r.extra);
    renderExtraFields();
    setEditing(r);
    renderPreview();
    switchTab('write');
    if (!stExists) toast('이 기록의 학생이 삭제되었습니다. 학생을 다시 선택해야 저장할 수 있습니다.');
  }

  /* ================= 저장된 기록 화면 ================= */
  let viewingId = null;

  function renderRecords() {
    $('#recordCount').textContent = records.length;
    const fDate = $('#filterDate').value;
    const fStu = $('#filterStudent').value;

    // 날짜 칩
    const dates = [...new Set(records.map((r) => r.date))].sort().reverse();
    $('#dateChips').replaceChildren(
      ...dates.slice(0, 14).map((d) =>
        h('button', {
          type: 'button',
          class: 'chip' + (d === fDate ? ' active' : ''),
          onclick: () => {
            $('#filterDate').value = d === fDate ? '' : d;
            renderRecords();
          },
        }, `${formatKDate(d)} · ${records.filter((r) => r.date === d).length}건`)
      )
    );

    const list = records
      .filter((r) => (!fDate || r.date === fDate) && (!fStu || r.studentId === fStu))
      .sort((a, b) => (a.date === b.date ? (b.savedAt || '').localeCompare(a.savedAt || '') : b.date.localeCompare(a.date)));

    const box = $('#recordList');
    if (!records.length) {
      box.replaceChildren(h('div', { class: 'empty' }, '아직 저장된 기록이 없습니다.', h('br'), '기록 작성 탭에서 내용을 입력하고 저장해 보세요.'));
      return;
    }
    if (!list.length) {
      box.replaceChildren(h('div', { class: 'empty' }, '조건에 맞는 기록이 없습니다.'));
      return;
    }

    const groups = new Map();
    list.forEach((r) => {
      if (!groups.has(r.date)) groups.set(r.date, []);
      groups.get(r.date).push(r);
    });

    box.replaceChildren(
      ...[...groups].map(([date, items]) =>
        h('div', { class: 'day-group' },
          h('div', { class: 'day-head' }, formatKDate(date), h('span', {}, `${items.length}건`)),
          ...items.map((r) => {
            const snippet = (r.fields.status || r.fields.test || r.fields.note || Object.values(r.extra || {})[0] || '')
              .split('\n')[0];
            return h('div', { class: 'rec-item' },
              h('div', { class: 'rec-info' },
                h('div', {},
                  h('span', { class: 'rec-name' }, r.studentName),
                  h('span', { class: 'rec-tpl' }, `${r.templateName} · 저장 ${formatSavedAt(r.savedAt)}`)
                ),
                h('div', { class: 'rec-snippet' }, snippet || '(입력 내용 없음)')
              ),
              h('div', { class: 'rec-actions' },
                h('button', { type: 'button', class: 'btn btn-sm', onclick: () => openView(r.id) }, '보기'),
                h('button', { type: 'button', class: 'btn btn-sm', onclick: () => loadRecordToForm(r.id) }, '불러와서 수정'),
                h('button', { type: 'button', class: 'btn btn-sm btn-danger-ghost', onclick: () => deleteRecord(r.id) }, '삭제')
              )
            );
          })
        )
      )
    );
  }

  function deleteRecord(id) {
    const r = records.find((x) => x.id === id);
    if (!r) return;
    if (!confirm(`${formatKDate(r.date)} · ${r.studentName} 기록을 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`)) return;
    records = records.filter((x) => x.id !== id);
    saveRecords();
    if (editingId === id) setEditing(null);
    renderRecords();
    renderStudentSelects();
    toast('기록을 삭제했습니다.');
  }

  function openView(id) {
    const r = records.find((x) => x.id === id);
    if (!r) return;
    viewingId = id;
    $('#viewTitle').textContent = `${formatKDate(r.date)} · ${r.studentName}`;
    $('#viewText').textContent = r.text;
    $('#viewMeta').textContent = `템플릿: ${r.templateName} · 저장 시각: ${formatSavedAt(r.savedAt)} · 저장 위치: 이 브라우저`;
    const dlg = $('#viewDialog');
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else alert(r.text);
  }

  /* ================= 학생 화면 ================= */
  function renderStudents() {
    const ul = $('#studentList');
    if (!students.length) {
      ul.replaceChildren(h('li', { class: 'hint' }, '등록된 학생이 없습니다.'));
    } else {
      ul.replaceChildren(
        ...students.map((s) => {
          const n = records.filter((r) => r.studentId === s.id).length;
          return h('li', {},
            h('div', {},
              h('strong', {}, s.name),
              h('span', { class: 'st-meta' }, [s.grade, s.memo, `기록 ${n}건`].filter(Boolean).join(' · '))
            ),
            h('button', { type: 'button', class: 'btn btn-sm btn-danger-ghost', onclick: () => deleteStudent(s.id) }, '삭제')
          );
        })
      );
    }
    renderStudentSelects();
  }

  function addStudent(name, grade, memo) {
    students.push({ id: uid(), name, grade, memo, createdAt: new Date().toISOString() });
  }

  function deleteStudent(id) {
    const s = students.find((x) => x.id === id);
    if (!s) return;
    const n = records.filter((r) => r.studentId === id).length;
    const msg = n
      ? `${s.name} 학생을 삭제할까요?\n이 학생의 저장된 기록 ${n}건은 남아 있으며, 저장된 기록 탭에서 따로 삭제할 수 있습니다.`
      : `${s.name} 학생을 삭제할까요?`;
    if (!confirm(msg)) return;
    students = students.filter((x) => x.id !== id);
    saveStudents();
    renderStudents();
    renderPreview();
    toast('학생을 삭제했습니다.');
  }

  /* ================= 템플릿 화면 ================= */
  let editTplId = templates[0].id;
  let lastTplFocus = null;

  function editTpl() {
    return templates.find((t) => t.id === editTplId) || templates[0];
  }

  function renderTplList() {
    $('#tplList').replaceChildren(
      ...templates.map((t) =>
        h('li', {},
          h('button', {
            type: 'button',
            class: t.id === editTplId ? 'active' : '',
            onclick: () => { editTplId = t.id; renderTplEditor(); },
          },
          h('span', { class: 'tpl-name' }, t.name || '(이름 없음)'),
          h('span', { class: 'tpl-meta' }, `변수 ${extractVars(t).length}개`))
        )
      )
    );
  }

  function renderFoundVars() {
    const vars = extractVars(editTpl());
    const box = $('#foundVars');
    if (!vars.length) {
      box.replaceChildren(h('span', { class: 'hint' }, '아직 변수가 없습니다.'));
    } else {
      box.replaceChildren(
        ...vars.map((n) =>
          BUILTIN.has(n)
            ? h('span', { class: 'var-chip auto' }, `#{${n}}`, h('small', {}, '자동'))
            : h('span', { class: 'var-chip extra' }, `#{${n}}`, h('small', {}, '추가 입력칸'))
        )
      );
    }
    const len = editTpl().body.length;
    const cc = $('#tBodyCount');
    cc.textContent = `${len.toLocaleString()} / ${BODY_LIMIT.toLocaleString()}자 (변수 채우기 전)`;
    cc.classList.toggle('over', len > BODY_LIMIT);
  }

  function renderTplEditor() {
    const t = editTpl();
    editTplId = t.id;
    $('#tName').value = t.name || '';
    $('#tSub').value = t.sub || '';
    $('#tTitle').value = t.title || '';
    $('#tBody').value = t.body || '';
    renderTplList();
    renderFoundVars();
  }

  function onTplInput() {
    const t = editTpl();
    t.name = $('#tName').value;
    t.sub = $('#tSub').value;
    t.title = $('#tTitle').value;
    t.body = $('#tBody').value;
    saveTemplates();
    renderTplList();
    renderFoundVars();
    renderTemplateSelect();
    if ($('#fTemplate').value === t.id) {
      renderExtraFields();
      renderPreview();
    }
  }

  function insertVar(name) {
    const el = lastTplFocus || $('#tBody');
    const token = `#{${name}}`;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + token + el.value.slice(end);
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
    onTplInput();
  }

  function afterTemplatesChanged() {
    saveTemplates();
    renderTemplateSelect();
    renderTplEditor();
    renderExtraFields();
    renderPreview();
  }

  function renderVarTable() {
    $('#varTable').replaceChildren(
      ...BUILTIN_INFO.map(([n, src]) => h('tr', {}, h('td', {}, h('code', {}, `#{${n}}`)), h('td', {}, src)))
    );
    $('#insertChips').replaceChildren(
      ...BUILTIN_INFO.map(([n]) => h('button', { type: 'button', class: 'insert-chip', onclick: () => insertVar(n) }, `#{${n}}`)),
      h('button', {
        type: 'button',
        class: 'insert-chip',
        onclick: () => {
          const name = (prompt('새 변수 이름을 입력하세요. (예: 상담일, 다음수업일)') || '').trim().replace(/[#{}\n]/g, '');
          if (name) insertVar(name.slice(0, 30));
        },
      }, '＋ 새 변수')
    );
  }

  /* ================= 탭 ================= */
  function switchTab(name) {
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + name));
    if (name === 'records') renderRecords();
    if (name === 'write') renderPreview();
    window.scrollTo({ top: 0 });
  }

  /* ================= 이벤트 연결 ================= */
  function bind() {
    $$('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    $$('[data-goto]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.goto)));

    // 기록 작성
    ['fStudent', 'fDate', 'fStatus', 'fHomework', 'fTest', 'fNote'].forEach((id) =>
      $('#' + id).addEventListener('input', renderPreview)
    );
    $('#fStudent').addEventListener('change', renderPreview);
    $('#fTemplate').addEventListener('change', () => { renderExtraFields(); renderPreview(); });
    $('#recordForm').addEventListener('submit', onSaveRecord);
    $('#btnReset').addEventListener('click', () => {
      if (confirm('학습현황·과제·테스트·특이사항 입력 내용을 지울까요?\n(저장된 기록은 지워지지 않습니다)')) clearContent();
    });
    $('#btnCancelEdit').addEventListener('click', () => { setEditing(null); clearContent(); });
    $('#optHighlight').addEventListener('change', (e) => $('#phone').classList.toggle('no-hl', !e.target.checked));
    $('#btnCopy').addEventListener('click', () => copyText(composePlain(currentTpl(), currentValues())));

    // 기록 목록
    $('#filterDate').addEventListener('input', renderRecords);
    $('#filterStudent').addEventListener('change', renderRecords);
    $('#btnFilterReset').addEventListener('click', () => {
      $('#filterDate').value = '';
      $('#filterStudent').value = '';
      renderRecords();
    });
    $('#btnViewClose').addEventListener('click', () => $('#viewDialog').close());
    $('#btnViewCopy').addEventListener('click', () => {
      const r = records.find((x) => x.id === viewingId);
      if (r) copyText(r.text);
    });
    $('#btnViewEdit').addEventListener('click', () => {
      $('#viewDialog').close();
      if (viewingId) loadRecordToForm(viewingId);
    });
    $('#viewDialog').addEventListener('click', (e) => { if (e.target.id === 'viewDialog') e.target.close(); });

    // 학생
    $('#studentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#sName').value.trim();
      if (!name) { toast('이름을 입력하세요.'); $('#sName').focus(); return; }
      addStudent(name, $('#sGrade').value, $('#sMemo').value.trim());
      saveStudents();
      $('#sName').value = '';
      $('#sMemo').value = '';
      renderStudents();
      toast(`${name} 학생을 등록했습니다. (이 브라우저에 저장)`);
    });
    $('#btnSampleStudents').addEventListener('click', () => {
      const samples = [['김예시', '중2', '화목 A반'], ['이샘플', '중3', '월수금 B반'], ['박가상', '고1', '토요반']];
      let added = 0;
      samples.forEach(([n, g, m]) => {
        if (!students.some((s) => s.name === n)) { addStudent(n, g, m); added++; }
      });
      saveStudents();
      renderStudents();
      toast(added ? `가상학생 ${added}명을 추가했습니다.` : '예시 학생이 이미 등록되어 있습니다.');
    });

    // 템플릿
    ['tName', 'tSub', 'tTitle', 'tBody'].forEach((id) => {
      $('#' + id).addEventListener('input', onTplInput);
      if (id !== 'tName') $('#' + id).addEventListener('focus', (e) => (lastTplFocus = e.target));
    });
    $('#btnTplNew').addEventListener('click', () => {
      const t = {
        id: 'tpl-' + uid(),
        name: '새 템플릿',
        sub: '#{학원명}',
        title: '제목을 입력하세요',
        body: '안녕하세요, #{학생명} 학부모님.\n\n여기에 문구를 입력하고 #{변수명} 형식으로 변수를 넣어 보세요.\n\n📞 문의전화 : #{문의전화}',
      };
      templates.push(t);
      editTplId = t.id;
      afterTemplatesChanged();
      $('#tName').focus();
      $('#tName').select();
    });
    $('#btnTplCopy').addEventListener('click', () => {
      const t = Object.assign(clone(editTpl()), { id: 'tpl-' + uid() });
      t.name = (t.name || '템플릿') + ' 복사본';
      templates.push(t);
      editTplId = t.id;
      afterTemplatesChanged();
      toast('템플릿을 복제했습니다.');
    });
    $('#btnTplDelete').addEventListener('click', () => {
      if (templates.length <= 1) { toast('템플릿은 최소 1개가 있어야 합니다.'); return; }
      const t = editTpl();
      if (!confirm(`'${t.name}' 템플릿을 삭제할까요?\n이미 저장된 기록의 문구는 그대로 남습니다.`)) return;
      templates = templates.filter((x) => x.id !== t.id);
      editTplId = templates[0].id;
      afterTemplatesChanged();
      toast('템플릿을 삭제했습니다.');
    });
    $('#btnTplRestore').addEventListener('click', () => {
      if (!confirm('기본 템플릿 3개를 처음 상태로 되돌립니다.\n직접 만든 템플릿은 그대로 둡니다. 계속할까요?')) return;
      DEFAULT_TEMPLATES.forEach((d) => {
        const i = templates.findIndex((t) => t.id === d.id);
        if (i >= 0) templates[i] = clone(d);
        else templates.push(clone(d));
      });
      afterTemplatesChanged();
      toast('기본 템플릿을 되돌렸습니다.');
    });
    $('#btnTplUse').addEventListener('click', () => {
      $('#fTemplate').value = editTplId;
      renderExtraFields();
      switchTab('write');
    });

    // 학원 정보
    $('#setAcademy').addEventListener('input', (e) => {
      settings.academy = e.target.value;
      saveSettings();
      $('#academyLabel').textContent = settings.academy;
      renderPreview();
    });
    $('#setPhone').addEventListener('input', (e) => {
      settings.phone = e.target.value;
      saveSettings();
      renderPreview();
    });

    // 데이터 관리
    $('#btnExport').addEventListener('click', () => {
      const data = { exportedAt: new Date().toISOString(), note: '학습 알림톡 시제품 백업 (브라우저 저장 데이터)', students, records, templates, settings };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `alimtalk-prototype-backup-${todayStr()}.json` });
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    $('#btnWipe').addEventListener('click', () => {
      if (!confirm('이 브라우저에 저장된 학생, 기록, 템플릿, 학원 정보를 모두 지웁니다.\n되돌릴 수 없습니다. 계속할까요?')) return;
      try { Object.values(KEY).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* 무시 */ }
      location.reload();
    });
  }

  /* ================= 시작 ================= */
  function init() {
    if (!storageOK) $('#storageError').hidden = false;
    $('#academyLabel').textContent = settings.academy;
    $('#setAcademy').value = settings.academy;
    $('#setPhone').value = settings.phone;
    $('#fDate').value = todayStr();

    renderTemplateSelect();
    renderStudents();
    renderVarTable();
    renderTplEditor();
    renderExtraFields();
    renderRecords();
    renderPreview();
    bind();
  }

  init();
})();
