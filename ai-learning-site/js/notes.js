/* notes.js · 阅读笔记
 * 左侧课程目录选择章节 → 右侧阅读正文 → 侧边卡片新增笔记 / 标记重点 → 笔记列表。
 * 笔记写入 AIStore（localStorage），刷新后回显；删除立即生效。
 */
(function (root) {
  'use strict';

  var STORE = null;

  function each(list, fn) {
    Array.prototype.forEach.call(list, fn);
  }

  function toast(msg) {
    if (root.AIApp && root.AIApp.toast) root.AIApp.toast(msg);
  }

  function course() {
    return root.AI_COURSE;
  }

  /* ---------- 笔记列表 ---------- */

  function noteLabel(moduleId) {
    var mods = (course() && course().modules) || [];
    for (var i = 0; i < mods.length; i += 1) {
      if (mods[i].id === moduleId) return mods[i].navTitle;
    }
    return '综合笔记';
  }

  function emptyNoteEl() {
    var li = document.createElement('li');
    li.className = 'note-empty';
    li.textContent = '还没有笔记，读完一段后写下你的想法吧';
    return li;
  }

  function renderList() {
    var list = document.querySelector('[data-role="note-list"]');
    var countEl = document.querySelector('[data-role="note-count"]');
    var notes = STORE.getNotes();
    if (countEl) countEl.textContent = '(' + notes.length + ' 条)';
    if (!list) return;
    list.textContent = '';
    if (notes.length === 0) {
      list.appendChild(emptyNoteEl());
      return;
    }
    notes.forEach(function (note) {
      var li = document.createElement('li');
      li.className = 'note-item';

      var head = document.createElement('div');
      head.className = 'note-item-head';

      var tag = document.createElement('span');
      tag.className = 'note-tag';
      tag.textContent = noteLabel(note.moduleId);

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'note-delete';
      del.textContent = '删除';
      del.setAttribute('aria-label', '删除这条笔记');
      del.addEventListener('click', function () {
        STORE.removeNote(note.id);
        renderList();
        toast('笔记已删除');
      });

      head.appendChild(tag);
      head.appendChild(del);

      var body = document.createElement('p');
      body.className = 'note-text';
      body.textContent = note.text;

      var time = document.createElement('div');
      time.className = 'note-time';
      time.textContent = note.createdAt || '';

      li.appendChild(head);
      li.appendChild(body);
      li.appendChild(time);
      list.appendChild(li);
    });
  }

  /* ---------- 新增笔记 ---------- */

  function initComposer() {
    var select = document.getElementById('note-module');
    var area = document.getElementById('note-text');
    var addBtn = document.querySelector('[data-role="note-add"]');
    if (!area || !addBtn) return;

    addBtn.addEventListener('click', function () {
      var text = area.value.trim();
      if (!text) {
        toast('先写下笔记内容再保存');
        return;
      }
      STORE.addNote(select ? select.value : '', text);
      area.value = '';
      renderList();
      toast('笔记已保存');
    });
  }

  /* ---------- 入口 ---------- */

  function init() {
    STORE = root.AIStore;
    if (!STORE) return;
    initComposer();
    renderList();
  }

  root.AINotes = { init: init, renderList: renderList };
})(typeof window !== 'undefined' ? window : globalThis);
