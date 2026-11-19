(() => {
  'use strict';

  // Project settings for the shared, anonymous Supabase memo board.
  const SUPABASE_URL = 'https://fsijzsatcakdvamtmwck.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_9m2y_1Px8SLxwtSK0cazKQ_a6Yhj29V';
  const TABLE = 'memos';

  const elements = {
    list: document.querySelector('#memoList'),
    count: document.querySelector('#memoCount'),
    empty: document.querySelector('#emptyState'),
    emptyTitle: document.querySelector('#emptyTitle'),
    emptyMessage: document.querySelector('#emptyMessage'),
    search: document.querySelector('#searchInput'),
    dialog: document.querySelector('#memoDialog'),
    form: document.querySelector('#memoForm'),
    dialogTitle: document.querySelector('#dialogTitle'),
    title: document.querySelector('#memoTitle'),
    content: document.querySelector('#memoContent'),
    save: document.querySelector('#saveButton'),
    toast: document.querySelector('#toast'),
    emptyCreate: document.querySelector('#emptyCreateButton')
  };

  let memos = [];
  let editingId = null;
  let toastTimer;
  let busy = false;

  function headers(prefer) {
    return {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    };
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove('show'), 3000);
  }

  async function request(path, options = {}) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, options);
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body.message || body.details || body.hint || '';
      } catch (_) { /* response may not contain JSON */ }
      throw new Error(detail || `Supabase 요청 오류 (${response.status})`);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  async function loadMemos() {
    try {
      const data = await request(`${TABLE}?select=id,title,content,created_at,updated_at&order=updated_at.desc`, {
        headers: headers()
      });
      memos = data.map(row => ({
        id: row.id,
        title: row.title,
        content: row.content,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
      render();
    } catch (error) {
      showToast(`메모를 불러오지 못했습니다: ${error.message}`);
      elements.list.hidden = true;
      elements.empty.hidden = false;
      elements.emptyTitle.textContent = '메모를 불러오지 못했습니다';
      elements.emptyMessage.textContent = 'Supabase 테이블과 RLS 정책을 확인한 뒤 새로고침해 주세요.';
      elements.emptyCreate.hidden = true;
    }
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function createButton(label, icon, className, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `icon-button ${className || ''}`.trim();
    button.setAttribute('aria-label', label);
    button.title = label;
    button.textContent = icon;
    button.addEventListener('click', event => {
      event.stopPropagation();
      action();
    });
    return button;
  }

  function render() {
    const query = elements.search.value.trim().toLocaleLowerCase('ko-KR');
    const filtered = memos
      .filter(memo => `${memo.title}\n${memo.content}`.toLocaleLowerCase('ko-KR').includes(query))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    elements.count.textContent = String(memos.length);
    elements.list.replaceChildren();
    elements.empty.hidden = filtered.length > 0;
    elements.list.hidden = filtered.length === 0;

    if (memos.length > 0 && filtered.length === 0) {
      elements.emptyTitle.textContent = '검색 결과가 없습니다';
      elements.emptyMessage.textContent = '다른 검색어를 입력해 보세요.';
      elements.emptyCreate.hidden = true;
    } else {
      elements.emptyTitle.textContent = '아직 메모가 없습니다';
      elements.emptyMessage.textContent = '첫 메모를 작성해 아이디어를 기록해 보세요.';
      elements.emptyCreate.hidden = false;
    }

    for (const memo of filtered) {
      const card = document.createElement('article');
      card.className = 'memo-card';
      const main = document.createElement('div');
      main.className = 'memo-main';
      main.tabIndex = 0;
      main.setAttribute('role', 'button');
      main.setAttribute('aria-label', `${memo.title} 메모 보기 및 수정`);
      const title = document.createElement('h3');
      title.className = 'memo-title';
      title.textContent = memo.title;
      const preview = document.createElement('p');
      preview.className = 'memo-preview';
      preview.textContent = memo.content;
      const date = document.createElement('time');
      date.className = 'memo-date';
      date.dateTime = memo.updatedAt;
      date.textContent = `수정 ${formatDate(memo.updatedAt)}`;
      main.append(title, preview, date);
      main.addEventListener('click', () => openEditor(memo.id));
      main.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openEditor(memo.id);
        }
      });

      const actions = document.createElement('div');
      actions.className = 'memo-actions';
      actions.append(
        createButton('메모 수정', '✎', 'edit', () => openEditor(memo.id)),
        createButton('메모 삭제', '⌫', 'delete', () => deleteMemo(memo.id))
      );
      card.append(main, actions);
      elements.list.append(card);
    }
  }

  function openEditor(id = null) {
    editingId = id;
    const memo = memos.find(item => item.id === id);
    elements.dialogTitle.textContent = memo ? '메모 수정' : '새 메모';
    elements.save.textContent = memo ? '변경사항 저장' : '메모 저장';
    elements.title.value = memo ? memo.title : '';
    elements.content.value = memo ? memo.content : '';
    elements.dialog.showModal();
    requestAnimationFrame(() => elements.title.focus());
  }

  function closeEditor() {
    elements.dialog.close();
    elements.form.reset();
    editingId = null;
  }

  async function deleteMemo(id) {
    const memo = memos.find(item => item.id === id);
    if (!memo || busy || !window.confirm(`“${memo.title}” 메모를 삭제할까요?`)) return;
    busy = true;
    try {
      await request(`${TABLE}?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE', headers: headers('return=minimal')
      });
      memos = memos.filter(item => item.id !== id);
      render();
      showToast('메모를 삭제했습니다.');
    } catch (error) {
      showToast(`메모를 삭제하지 못했습니다: ${error.message}`);
    } finally {
      busy = false;
    }
  }

  document.querySelector('#newMemoButton').addEventListener('click', () => openEditor());
  elements.emptyCreate.addEventListener('click', () => openEditor());
  document.querySelector('#closeDialogButton').addEventListener('click', closeEditor);
  document.querySelector('#cancelButton').addEventListener('click', closeEditor);
  elements.search.addEventListener('input', render);
  elements.form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const title = elements.title.value.trim();
    const content = elements.content.value.trim();
    if (!title || !content) return;

    busy = true;
    elements.save.disabled = true;
    const wasEditing = Boolean(editingId);
    try {
      if (wasEditing) {
        await request(`${TABLE}?id=eq.${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          headers: headers('return=minimal'),
          body: JSON.stringify({ title, content, updated_at: new Date().toISOString() })
        });
        showToast('메모를 수정했습니다.');
      } else {
        await request(TABLE, {
          method: 'POST',
          headers: headers('return=minimal'),
          body: JSON.stringify({ title, content })
        });
        showToast('메모를 저장했습니다.');
      }
      closeEditor();
      await loadMemos();
    } catch (error) {
      showToast(`메모를 저장하지 못했습니다: ${error.message}`);
    } finally {
      busy = false;
      elements.save.disabled = false;
    }
  });

  elements.dialog.addEventListener('click', event => {
    if (event.target === elements.dialog) closeEditor();
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !elements.dialog.open && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      event.preventDefault();
      elements.search.focus();
    }
  });

  render();
  loadMemos();
})();
