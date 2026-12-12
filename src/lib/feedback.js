/**
 * 问题反馈的提交渠道。
 *
 * 切换渠道只改这里：
 * - `github`：打开 GitHub 的新建 issue 页面
 * - `mailto`：打开本机邮件客户端（当前渠道）
 *
 * 两种方式都只是打开新窗口 / 邮件客户端，不发任何后台请求。
 */

/** @type {'github' | 'mailto'} */
export const FEEDBACK_CHANNEL = 'mailto';

/** GitHub 新建 issue 的地址（切回 github 渠道时使用）。 */
export const FEEDBACK_GITHUB_ISSUE_URL =
  'https://github.com/hinaworkshop46/wakamono-jiten/issues/new';

/**
 * 反馈邮箱在运行时解码，避免源码与构建产物里出现连续明文地址被采集。
 * 改地址时：把新地址做 base64（`printf '%s' '新地址' | base64`）后替换这里。
 */
const FEEDBACK_MAILBOX_B64 = 'd2FrYW1vbm9rb3RvYmFfZmJAMTYzLmNvbQ==';

/** mailto 渠道的收件地址（运行时解码）。 */
export const FEEDBACK_EMAIL = atob(FEEDBACK_MAILBOX_B64);

/** 当前页标题优先，没有标题时退回路径。 */
function pageLabel(pageUrl, pageTitle) {
  const title = String(pageTitle ?? '').trim();
  if (title !== '') return title;
  try {
    return new URL(pageUrl).pathname;
  } catch {
    return String(pageUrl ?? '').trim();
  }
}

/**
 * 拼出反馈链接。内容为空时返回空字符串。
 *
 * @param {{ pageUrl?: string, pageTitle?: string, message?: string, contact?: string }} fields
 * @returns {string}
 */
export function buildFeedbackUrl({
  pageUrl = '',
  pageTitle = '',
  message = '',
  contact = '',
} = {}) {
  const text = String(message ?? '').trim();
  if (text === '') return '';

  const page = String(pageUrl ?? '').trim();
  const contactText = String(contact ?? '').trim();
  const label = pageLabel(page, pageTitle);
  const subject = label === '' ? '[反馈]' : `[反馈] ${label}`;

  const bodyLines = [];
  if (page !== '') bodyLines.push(`页面：${page}`, '');
  bodyLines.push(text);
  if (contactText !== '') bodyLines.push('', `联系方式：${contactText}`);
  const body = bodyLines.join('\n');

  if (FEEDBACK_CHANNEL === 'mailto') {
    return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  if (FEEDBACK_CHANNEL === 'github') {
    return `${FEEDBACK_GITHUB_ISSUE_URL}?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return '';
}
