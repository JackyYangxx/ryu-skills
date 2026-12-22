(function () {
  'use strict';

  var STORAGE_KEY = 'html-annotations-v1::' + location.pathname;
  var UI_SELECTOR = '#qa-root, #qa-toolbar, #qa-sidebar, #qa-popover, #qa-modal, #qa-toast, #qa-file-input, #TOC, .toc, [data-qa-ignore], script, style, noscript';
  var root = document.body;
  var DOC_TITLE = (window.__QA_DOC_TITLE__ || document.title || 'HTML 文档').trim();
  var annotations = [];
  var activeId = null;
  var editingId = null;
  var pendingSelection = null;
  var toastTimer = null;

  function $(sel, el) { return (el || document).querySelector(sel); }
  function inUI(node) {
    return node instanceof Element && !!node.closest(UI_SELECTOR);
  }
  function inToc(node) {
    var el = node && node.nodeType === Node.ELEMENT_NODE ? node : node && node.parentElement;
    return !!el && !!el.closest('#TOC, .toc, [data-qa-ignore]');
  }
  function isExcluded(node) {
    var el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !el || !!el.closest(UI_SELECTOR);
  }

  function textNodes() {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.length) return NodeFilter.FILTER_REJECT;
        if (isExcluded(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  function contentText() {
    return textNodes().map(function (n) { return n.nodeValue; }).join('');
  }

  function offsetAt(container, offset) {
    var r = document.createRange();
    r.selectNodeContents(root);
    r.setEnd(container, offset);
    // 用 cloneContents 的 textContent 计数，避免 Range.toString() 在块级元素之间插入额外换行。
    return r.cloneContents().textContent.length;
  }

  function rangeFromOffsets(start, end) {
    var nodes = textNodes();
    var pos = 0;
    var startNode = null, startOffset = 0, endNode = null, endOffset = 0;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var len = node.nodeValue.length;
      if (startNode === null && start >= pos && start <= pos + len) {
        startNode = node;
        startOffset = start - pos;
      }
      if (endNode === null && end >= pos && end <= pos + len) {
        endNode = node;
        endOffset = end - pos;
        break;
      }
      pos += len;
    }
    if (!startNode || !endNode) return null;
    var r = document.createRange();
    r.setStart(startNode, startOffset);
    r.setEnd(endNode, endOffset);
    return r;
  }

  function locate(ann) {
    if (!ann || typeof ann.start !== 'number' || typeof ann.end !== 'number') return null;
    var r = rangeFromOffsets(ann.start, ann.end);
    if (r && r.toString() === ann.quote) return r;

    var text = contentText();
    var quote = ann.quote || '';
    if (!quote) return null;
    var idx = text.indexOf(quote);
    var fallback = -1;
    while (idx !== -1) {
      var pre = text.slice(Math.max(0, idx - 40), idx);
      var suf = text.slice(idx + quote.length, idx + quote.length + 40);
      if ((!ann.prefix || pre.slice(-ann.prefix.length) === ann.prefix) &&
          (!ann.suffix || suf.slice(0, ann.suffix.length) === ann.suffix)) {
        fallback = idx;
        break;
      }
      idx = text.indexOf(quote, idx + 1);
    }
    if (fallback === -1) fallback = text.indexOf(quote);
    if (fallback === -1) return null;
    return rangeFromOffsets(fallback, fallback + quote.length);
  }

  function selectionInfo() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    if (isExcluded(range.startContainer) || isExcluded(range.endContainer)) return null;
    if (inToc(range.startContainer) || inToc(range.endContainer)) return null;

    var quote = sel.toString();
    if (!quote.trim()) return null;

    var start = offsetAt(range.startContainer, range.startOffset);
    var end = offsetAt(range.endContainer, range.endOffset);
    if (end <= start) return null;

    var text = contentText();
    return {
      range: range.cloneRange(),
      quote: quote,
      start: start,
      end: end,
      prefix: text.slice(Math.max(0, start - 40), start),
      suffix: text.slice(end, end + 40),
      rect: range.getBoundingClientRect()
    };
  }

  function showPopover(info) {
    var pop = $('#qa-popover');
    var rect = info.rect;
    pop.hidden = false;
    var popW = 118, popH = 36;
    var left = rect.left + rect.width / 2 - popW / 2;
    var top = rect.bottom + 8;
    left = Math.max(8, Math.min(left, window.innerWidth - popW - 8));
    if (top + popH > window.innerHeight - 8) top = rect.top - popH - 8;
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    pendingSelection = info;
  }

  function hidePopover() {
    $('#qa-popover').hidden = true;
  }

  function showModal() {
    $('#qa-modal').hidden = false;
    setTimeout(function () { $('#qa-comment').focus(); }, 30);
  }

  function closeModal() {
    $('#qa-modal').hidden = true;
    editingId = null;
    pendingSelection = null;
  }

  function openModalForSelection() {
    if (!pendingSelection) return;
    editingId = null;
    var quote = pendingSelection.quote.trim();
    $('#qa-modal-title').textContent = '添加批注';
    $('#qa-modal-quote').textContent = quote.length > 500 ? quote.slice(0, 500) + '…' : quote;
    $('#qa-comment').value = '';
    $('#qa-modal-save').textContent = '保存批注';
    hidePopover();
    showModal();
  }

  function openEdit(id) {
    var ann = annotations.find(function (a) { return a.id === id; });
    if (!ann) return;
    editingId = id;
    pendingSelection = null;
    var quote = ann.quote.trim();
    $('#qa-modal-title').textContent = '编辑批注';
    $('#qa-modal-quote').textContent = quote.length > 500 ? quote.slice(0, 500) + '…' : quote;
    $('#qa-comment').value = ann.comment;
    $('#qa-modal-save').textContent = '保存修改';
    showModal();
  }

  function saveModal() {
    var text = $('#qa-comment').value.trim();
    if (!text) {
      toast('批注内容不能为空');
      $('#qa-comment').focus();
      return;
    }

    if (editingId) {
      var ann = annotations.find(function (a) { return a.id === editingId; });
      if (ann) {
        ann.comment = text;
        ann.updatedAt = new Date().toISOString();
        activeId = ann.id;
      }
      toast('批注已更新');
    } else {
      if (!pendingSelection) return;
      var now = new Date().toISOString();
      var item = {
        id: uid(),
        quote: pendingSelection.quote,
        prefix: pendingSelection.prefix,
        suffix: pendingSelection.suffix,
        start: pendingSelection.start,
        end: pendingSelection.end,
        comment: text,
        createdAt: now,
        updatedAt: now
      };
      annotations.push(item);
      activeId = item.id;
      toast('批注已保存');
    }

    save();
    closeModal();
    renderAll();
    openSidebar();
    var sel = window.getSelection();
    if (sel) sel.removeAllRanges();
  }

  function renderAll() {
    renderHighlights();
    renderSidebar();
    $('#qa-count').textContent = String(annotations.length);
  }

  function renderHighlights() {
    if (!window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
    CSS.highlights.delete('qa-annotation');
    CSS.highlights.delete('qa-annotation-active');
    var normal = [];
    var active = [];
    annotations.forEach(function (ann) {
      var r = locate(ann);
      ann._missing = !r;
      if (!r) return;
      if (ann.id === activeId) active.push(r);
      else normal.push(r);
    });
    if (normal.length) {
      var normalHighlight = new Highlight();
      normal.forEach(function (r) { normalHighlight.add(r); });
      CSS.highlights.set('qa-annotation', normalHighlight);
    }
    if (active.length) {
      var activeHighlight = new Highlight();
      active.forEach(function (r) { activeHighlight.add(r); });
      CSS.highlights.set('qa-annotation-active', activeHighlight);
    }
  }

  function renderSidebar() {
    var list = $('#qa-list');
    list.textContent = '';
    if (!annotations.length) {
      var empty = document.createElement('div');
      empty.className = 'qa-empty';
      empty.textContent = '选中正文文字，点击“添加批注”即可记录意见。批注自动保存在本机浏览器中。';
      list.appendChild(empty);
      return;
    }

    var sorted = annotations.slice().sort(function (a, b) {
      return (a.start - b.start) || String(a.createdAt).localeCompare(String(b.createdAt));
    });

    sorted.forEach(function (ann, i) {
      var item = document.createElement('div');
      item.className = 'qa-item' + (ann.id === activeId ? ' active' : '') + (ann._missing ? ' missing' : '');
      item.dataset.id = ann.id;

      var head = document.createElement('div');
      head.className = 'qa-item-head';
      var index = document.createElement('span');
      index.className = 'qa-index';
      index.textContent = String(i + 1);
      var time = document.createElement('span');
      time.className = 'qa-time';
      time.textContent = formatTime(ann.updatedAt || ann.createdAt);
      head.appendChild(index);
      head.appendChild(time);

      var quote = document.createElement('div');
      quote.className = 'qa-item-quote';
      var qt = ann.quote.trim();
      quote.textContent = qt.length > 160 ? qt.slice(0, 160) + '…' : qt;

      var comment = document.createElement('div');
      comment.className = 'qa-item-comment';
      comment.textContent = ann.comment;

      item.appendChild(head);
      item.appendChild(quote);
      item.appendChild(comment);

      if (ann._missing) {
        var missing = document.createElement('div');
        missing.className = 'qa-missing';
        missing.textContent = '原文位置已变化，无法定位高亮';
        item.appendChild(missing);
      }

      var actions = document.createElement('div');
      actions.className = 'qa-item-actions';
      ['locate', 'edit', 'delete'].forEach(function (action) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.action = action;
        btn.textContent = action === 'locate' ? '定位' : action === 'edit' ? '编辑' : '删除';
        actions.appendChild(btn);
      });
      item.appendChild(actions);
      list.appendChild(item);
    });
  }

  function activate(id) {
    var ann = annotations.find(function (a) { return a.id === id; });
    if (!ann) return;
    activeId = id;
    renderHighlights();
    renderSidebar();
    var r = locate(ann);
    if (r) {
      var rect = r.getBoundingClientRect();
      var top = Math.max(0, rect.top + window.scrollY - 120);
      window.scrollTo({ top: top, behavior: 'smooth' });
    } else {
      toast('原文位置已变化，无法定位');
    }
    openSidebar();
  }

  function deleteAnnotation(id) {
    if (!annotations.some(function (a) { return a.id === id; })) return;
    if (!confirm('确定删除这条批注？')) return;
    annotations = annotations.filter(function (a) { return a.id !== id; });
    if (activeId === id) activeId = null;
    save();
    renderAll();
    toast('批注已删除');
  }

  function onListClick(e) {
    var item = e.target.closest('.qa-item');
    if (!item) return;
    var id = item.dataset.id;
    var btn = e.target.closest('button[data-action]');
    if (!btn) {
      activate(id);
      return;
    }
    var action = btn.dataset.action;
    if (action === 'locate') activate(id);
    else if (action === 'edit') openEdit(id);
    else if (action === 'delete') deleteAnnotation(id);
  }

  function caretAtPoint(x, y) {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(x, y);
      if (!pos) return null;
      var r = document.createRange();
      r.setStart(pos.offsetNode, pos.offset);
      r.collapse(true);
      return r;
    }
    return null;
  }

  function eventInUI(e) {
    if (inUI(e.target)) return true;
    // The sidebar list is re-rendered on click, so e.target may already be detached by
    // the time the event reaches document. Fall back to the dispatch path.
    var path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    for (var i = 0; i < path.length; i++) {
      if (path[i] instanceof Element && path[i].closest(UI_SELECTOR)) return true;
    }
    return false;
  }

  function onDocumentClick(e) {
    if (eventInUI(e)) return;
    var hits = [];
    if (window.CSS && CSS.highlights) {
      var caret = caretAtPoint(e.clientX, e.clientY);
      if (caret) {
        annotations.forEach(function (ann) {
          var r = locate(ann);
          if (!r) return;
          try {
            if (r.comparePoint(caret.startContainer, caret.startOffset) === 0) {
              hits.push({ ann: ann, range: r });
            }
          } catch (_) { /* ignore */ }
        });
      }
    }
    if (hits.length) {
      hits.sort(function (a, b) { return a.range.toString().length - b.range.toString().length; });
      e.preventDefault();
      activate(hits[0].ann.id);
      return;
    }
    // Clicking anywhere on the page outside the toolbar/sidebar closes the sidebar.
    if ($('#qa-sidebar').classList.contains('open')) closeSidebar();
  }

  function openSidebar() {
    document.body.classList.add('qa-sidebar-open');
    $('#qa-sidebar').classList.add('open');
    $('#qa-sidebar').setAttribute('aria-hidden', 'false');
    hidePopover();
  }

  function closeSidebar() {
    document.body.classList.remove('qa-sidebar-open');
    $('#qa-sidebar').classList.remove('open');
    $('#qa-sidebar').setAttribute('aria-hidden', 'true');
  }

  function toggleSidebar() {
    if ($('#qa-sidebar').classList.contains('open')) closeSidebar();
    else openSidebar();
  }

  function toggleMenu() {
    var menu = $('#qa-menu');
    menu.hidden = !menu.hidden;
    $('#qa-menu-btn').setAttribute('aria-expanded', String(!menu.hidden));
  }

  function hideMenu() {
    $('#qa-menu').hidden = true;
    $('#qa-menu-btn').setAttribute('aria-expanded', 'false');
  }

  function toast(message) {
    var el = $('#qa-toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function formatTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
  }

  function uid() {
    return 'ann_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function plainAnnotation(a) {
    return {
      id: a.id,
      quote: a.quote,
      prefix: a.prefix,
      suffix: a.suffix,
      start: a.start,
      end: a.end,
      comment: a.comment,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt
    };
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(annotations.map(plainAnnotation)));
    } catch (err) {
      toast('批注保存失败：浏览器存储不可用，请及时导出备份');
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      var list = Array.isArray(data) ? data : (data && data.annotations);
      if (!Array.isArray(list)) return;
      annotations = list.filter(function (a) {
        return a && typeof a.quote === 'string' && typeof a.comment === 'string' &&
          typeof a.start === 'number' && typeof a.end === 'number';
      });
    } catch (_) {
      annotations = [];
    }
  }

  function download(name, content, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function safeName(s) {
    return String(s || 'document').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'document';
  }

  function stamp() {
    var d = new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  function exportMarkdown() {
    if (!annotations.length) { toast('暂无批注可导出'); return; }
    var sorted = annotations.slice().sort(function (a, b) { return a.start - b.start; });
    var lines = [
      '# ' + DOC_TITLE + ' 批注',
      '',
      '导出时间：' + new Date().toLocaleString('zh-CN'),
      '',
      '批注数量：' + sorted.length,
      ''
    ];
    sorted.forEach(function (a, i) {
      lines.push('## ' + (i + 1) + '. 批注', '');
      lines.push('原文：', '');
      a.quote.trim().split(/\r?\n/).forEach(function (line) {
        lines.push('> ' + line);
      });
      lines.push('', '批注：' + a.comment, '');
      lines.push('时间：' + formatTime(a.updatedAt || a.createdAt), '');
    });
    download(safeName(DOC_TITLE) + '-批注-' + stamp() + '.md', lines.join('\n'), 'text/markdown;charset=utf-8');
    toast('批注已导出');
  }

  function exportJson() {
    if (!annotations.length) { toast('暂无批注可导出'); return; }
    var data = {
      version: 1,
      report: DOC_TITLE,
      exportedAt: new Date().toISOString(),
      annotations: annotations.map(plainAnnotation)
    };
    download(safeName(DOC_TITLE) + '-批注-' + stamp() + '.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast('批注 JSON 已导出');
  }

  function importJson(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var list = Array.isArray(data) ? data : (data && data.annotations);
        if (!Array.isArray(list)) throw new Error('文件格式不正确');
        var cleaned = list.filter(function (a) {
          return a && typeof a.quote === 'string' && a.quote.trim() &&
            typeof a.comment === 'string' && typeof a.start === 'number' && typeof a.end === 'number';
        }).map(function (a) {
          var now = new Date().toISOString();
          return {
            id: a.id || uid(),
            quote: a.quote,
            prefix: a.prefix || '',
            suffix: a.suffix || '',
            start: a.start,
            end: a.end,
            comment: a.comment,
            createdAt: a.createdAt || now,
            updatedAt: a.updatedAt || a.createdAt || now
          };
        });
        if (!cleaned.length) throw new Error('没有有效批注');
        if (!confirm('将导入 ' + cleaned.length + ' 条批注，并覆盖当前 ' + annotations.length + ' 条批注，是否继续？')) return;
        annotations = cleaned;
        activeId = null;
        save();
        renderAll();
        openSidebar();
        toast('批注已导入');
      } catch (err) {
        toast('导入失败：' + (err.message || '文件格式不正确'));
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function clearAll() {
    if (!annotations.length) { toast('暂无批注'); return; }
    if (!confirm('确定清空全部 ' + annotations.length + ' 条批注？此操作不可恢复。')) return;
    annotations = [];
    activeId = null;
    save();
    renderAll();
    toast('已清空全部批注');
  }

  function bind() {
    document.addEventListener('mouseup', function (e) {
      if (inUI(e.target)) return;
      setTimeout(function () {
        var info = selectionInfo();
        if (info) showPopover(info);
        else hidePopover();
      }, 10);
    });

    document.addEventListener('mousedown', function (e) {
      if (!(e.target.closest && e.target.closest('#qa-popover'))) hidePopover();
      if (!(e.target.closest && e.target.closest('#qa-menu-wrap'))) hideMenu();
    });

    window.addEventListener('scroll', hidePopover, { passive: true });
    window.addEventListener('resize', hidePopover);

    $('#qa-popover').addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('#qa-popover').addEventListener('click', function (e) {
      if (e.target.closest('#qa-add-btn')) openModalForSelection();
    });

    $('#qa-toggle-list').addEventListener('click', toggleSidebar);
    $('#qa-sidebar-close').addEventListener('click', closeSidebar);
    $('#qa-menu-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu();
    });
    $('#qa-menu').addEventListener('click', function (e) {
      if (e.target.closest('button')) hideMenu();
    });

    $('#qa-export-md').addEventListener('click', exportMarkdown);
    $('#qa-export-json').addEventListener('click', exportJson);
    $('#qa-import-json').addEventListener('click', function () { $('#qa-file-input').click(); });
    $('#qa-file-input').addEventListener('change', importJson);
    $('#qa-clear').addEventListener('click', clearAll);

    $('#qa-list').addEventListener('click', onListClick);
    $('#qa-modal-cancel').addEventListener('click', closeModal);
    $('#qa-modal-save').addEventListener('click', saveModal);
    $('#qa-modal .qa-modal-backdrop').addEventListener('click', closeModal);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeModal();
        hideMenu();
        hidePopover();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('#qa-modal').hidden) {
        saveModal();
      }
    });

    document.addEventListener('click', onDocumentClick);
  }

  function init() {
    load();
    bind();
    renderAll();
    if (annotations.length) toast('已加载 ' + annotations.length + ' 条批注');
    if (!window.CSS || !CSS.highlights) {
      toast('当前浏览器不支持高亮批注，建议使用 Chrome/Edge 105+');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();