export async function copyTextToClipboard(
  text: string,
  clipboard: Pick<Clipboard, 'writeText'> | null =
    typeof navigator === 'undefined' ? null : navigator.clipboard,
): Promise<void> {
  if (!clipboard?.writeText) {
    throw new Error('当前浏览器不支持剪贴板，请手动复制。');
  }
  await clipboard.writeText(text);
}
