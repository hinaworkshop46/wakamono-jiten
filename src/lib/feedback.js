/**
 * 问题反馈的提交渠道。
 *
 * 切换渠道只改这里：
 * - `github`：打开 GitHub 的新建 issue 页面（默认）
 * - `mailto`：打开本机邮件客户端
 *
 * 两种方式都只是打开新窗口 / 邮件客户端，不发任何后台请求。
 */

/** @type {'github' | 'mailto'} */
export const FEEDBACK_CHANNEL = 'github';

/** GitHub 新建 issue 的地址（渠道确定后与 FEEDBACK_EMAIL 一起改）。 */
export const FEEDBACK_GITHUB_ISSUE_URL =
  'https://github.com/hinaworkshop46/wakamono-jiten/issues/new';

/** mailto 渠道的收件地址（当前占位，切换渠道时改成真实地址）。 */
export const FEEDBACK_EMAIL = 'hinaworkshop46@users.noreply.github.com';

/**
 * 拼出反馈链接。内容为空时返回空字符串。
 *
 * @param {{ pageUrl?: string, message?: string, contact?: string }} fields
 * @returns {string}
 */
export function buildFeedbackUrl({ pageUrl = '', message = '', contact = '' } = {}) {
  const text = String(message ?? '').trim();
  if (text === '') return '';

  const page = String(pageUrl ?? '').trim();
  const contactText = String(contact ?? '').trim();
  const title = page === '' ? '问题反馈' : `问题反馈：${page}`;

  const bodyLines = [];
  if (page !== '') bodyLines.push(`页面：${page}`, '');
  bodyLines.push(text);
  if (contactText !== '') bodyLines.push('', `联系方式：${contactText}`);
  const body = bodyLines.join('\n');

  if (FEEDBACK_CHANNEL === 'mailto') {
    return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }

  if (FEEDBACK_CHANNEL === 'github') {
    return `${FEEDBACK_GITHUB_ISSUE_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }

  return '';
}
