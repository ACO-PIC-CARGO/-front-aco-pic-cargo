// Builds an unsent .eml message: Outlook opens it as an editable draft with its HTML body,
// which a mailto: link cannot carry.

export interface EmlDraft {
  to?: string | null;
  bcc?: string | null;
  replyTo?: string | null;
  subject?: string | null;
  html: string;
}

function utf8Base64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// Mail clients accept several addresses separated by commas; the app sometimes stores them with ";".
function addressList(value?: string | null) {
  return (value ?? "")
    .split(/[;,]/)
    .map((address) => address.trim())
    .filter(Boolean)
    .join(", ");
}

export function buildEml({ to, bcc, replyTo, subject, html }: EmlDraft) {
  const headers = [
    "MIME-Version: 1.0",
    "X-Unsent: 1",
    `To: ${addressList(to)}`,
    bcc ? `Bcc: ${addressList(bcc)}` : "",
    replyTo ? `Reply-To: ${addressList(replyTo)}` : "",
    `Subject: =?UTF-8?B?${utf8Base64(subject ?? "")}?=`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ].filter(Boolean);
  const body = utf8Base64(html).replace(/.{1,76}/g, "$&\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${body}`;
}

export function downloadEml(draft: EmlDraft, fileName: string) {
  const url = URL.createObjectURL(new Blob([buildEml(draft)], { type: "message/rfc822" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".eml") ? fileName : `${fileName}.eml`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Copies the HTML with its format, so it is pasted into the mail with Ctrl+V.
// The Clipboard API needs HTTPS or localhost; elsewhere the selected copy keeps the format too.
export async function copyHtml(html: string) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }) })]);
    return true;
  } catch {
    const holder = document.createElement("div");
    holder.contentEditable = "true";
    holder.style.cssText = "position:fixed;left:-99999px;top:0;opacity:0;";
    holder.innerHTML = html;
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const copied = document.execCommand("copy");
    selection?.removeAllRanges();
    holder.remove();
    return copied;
  }
}

export function mailtoUrl({ to, bcc, subject, body }: { to?: string | null; bcc?: string | null; subject?: string | null; body?: string }) {
  const params = [
    bcc ? `bcc=${encodeURIComponent(addressList(bcc))}` : "",
    `subject=${encodeURIComponent(subject ?? "")}`,
    body ? `body=${encodeURIComponent(body)}` : "",
  ].filter(Boolean);
  return `mailto:${addressList(to).split(", ").map((address) => encodeURIComponent(address).replace(/%40/g, "@")).join(",")}?${params.join("&")}`;
}

// Opens the PC's default mail app. A browser cannot tell whether one exists: when an app opens,
// the page loses focus; if that does not happen within the wait, it resolves false.
export function openMailApp(url: string, waitMs = 6000) {
  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (opened: boolean) => {
      if (done) return;
      done = true;
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onLeave);
      clearTimeout(timer);
      resolve(opened);
    };
    const onLeave = () => finish(true);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onLeave);
    const timer = setTimeout(() => finish(false), waitMs);
    window.location.href = url;
  });
}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;

// First candidate that is a valid email: a user's email, else the username when it is an email.
export function firstValidEmail(...candidates: (string | null | undefined)[]) {
  return candidates.map((value) => value?.trim() ?? "").find((value) => EMAIL_RE.test(value)) ?? "";
}
