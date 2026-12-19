/**
 * 让一个滚动容器始终贴在底部（聊天类界面的标准行为）。
 *
 * 触发重贴的三种情况：
 *  1. 子节点增删 / 文本变化     → MutationObserver
 *  2. 元素尺寸变化（字号、换行）→ ResizeObserver
 *  3. 长辈超大字模式切换        → 监听 <html data-elder-mode>
 *
 * 用户主动向上翻阅超过 28px 后自动停止贴底，不打断回看；
 * 一旦重新滚回底部，贴底行为自动恢复。
 *
 * @param node 滚动容器（需已设置 overflow-y: auto/scroll）
 * @returns 清理函数，组件卸载时调用
 */
export function stickToBottom(node: HTMLElement): () => void {
  const state = { stick: true, raf: 0, disposed: false };

  const pin = () => {
    if (state.disposed || !state.stick) return;
    node.scrollTop = node.scrollHeight;
  };

  const schedule = () => {
    if (state.disposed) return;
    window.cancelAnimationFrame(state.raf);
    state.raf = window.requestAnimationFrame(pin);
  };

  const onScroll = () => {
    const distance = node.scrollHeight - node.clientHeight - node.scrollTop;
    state.stick = distance < 28;
  };
  node.addEventListener('scroll', onScroll, { passive: true });

  const sizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
  if (sizeObserver) {
    sizeObserver.observe(node);
    Array.from(node.children).forEach((child) => sizeObserver.observe(child));
  }

  const contentObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver((mutations) => {
          // 新增的子节点（聊天消息、图片卡片等）也要交给 ResizeObserver 观察：
          // 否则它们内部异步撑高（图片加载完成、字体回流）时不会触发重新贴底，
          // 而 childList 的 MutationObserver 只在“插入那一刻”触发一次，之后就管不到了。
          if (sizeObserver) {
            mutations.forEach((m) => {
              m.addedNodes.forEach((added) => {
                if (added.nodeType !== Node.ELEMENT_NODE) return;
                const el = added as HTMLElement;
                sizeObserver.observe(el);
                el.querySelectorAll('*').forEach((child) => sizeObserver.observe(child));
              });
            });
          }
          schedule();
        })
      : null;
  contentObserver?.observe(node, { childList: true, subtree: true, characterData: true });

  const rootObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(schedule)
      : null;
  rootObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-elder-mode'],
  });

  // 首次挂载立即贴底，并在布局稳定后的几个时间点补一次
  pin();
  const timers = [180, 620, 1500].map((delay) => window.setTimeout(pin, delay));

  return () => {
    state.disposed = true;
    window.cancelAnimationFrame(state.raf);
    node.removeEventListener('scroll', onScroll);
    contentObserver?.disconnect();
    rootObserver?.disconnect();
    sizeObserver?.disconnect();
    timers.forEach((timer) => window.clearTimeout(timer));
  };
}
