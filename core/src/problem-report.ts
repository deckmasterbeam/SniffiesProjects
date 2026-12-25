import type { ProblemReportOptions } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import PROBLEM_REPORT_CSS from "@core/problem-report.css";
import RAW_PROBLEM_REPORT_HTML from "@core/problem-report.html";
import { render } from "@core/render.js";
import { STRINGS } from "@core/strings.js";

const PROBLEM_REPORT_HTML = __PROBLEM_REPORT_ENABLED__ ? render(RAW_PROBLEM_REPORT_HTML) : "";

const SENT_CLOSE_DELAY_MS = 1200;

export { PROBLEM_REPORT_CSS, PROBLEM_REPORT_HTML };

/**
 * Sends a problem report
 *
 * @param options Where to send it and which client it is from
 * @param description What went wrong
 * @param email Where to follow up (optional)
 * @returns Resolves after the server accepts the report. Rejects if it is not configured or server refuses
 */
const submitProblemReport = async (
  options: ProblemReportOptions,
  description: string,
  email: string,
): Promise<void> => {
  if (!options.serverBase) {
    throw new Error("server not configured");
  }
  const res = await fetch(`${options.serverBase.replace(/\/+$/, "")}/api/problem-report`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.clientSecret}`,
    },
    body: JSON.stringify({
      description,
      email: email || undefined,
      userId: options.getUserId() || undefined,
      clientType: options.clientType,
      version: options.version,
    }),
  });
  if (!res.ok) {
    throw new Error(`problem report failed with status ${res.status}`);
  }
};

/**
 * Constructs the popup for the "Report a problem" button.
 *
 * @param container Element holding `PROBLEM_REPORT_HTML`.
 * @param options Where to send reports and which client they are from.
 * @returns None
 */
export const wireProblemReport = (container: Element, options: ProblemReportOptions): void => {
  if (!container.querySelector("dialog")) {
    return;
  }
  const dialog = qs<HTMLDialogElement>(container, "dialog");
  const form = qs<HTMLFormElement>(container, "form");
  const description = qs<HTMLTextAreaElement>(container, '[name="description"]');
  const email = qs<HTMLInputElement>(container, '[name="email"]');
  const status = qs<HTMLElement>(container, ".snp-problem-report-status");
  const send = qs<HTMLButtonElement>(container, ".snp-problem-report-send");

  const setStatus = (text: string, isError = false): void => {
    status.textContent = text;
    status.classList.toggle("error", isError);
  };

  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  qs(container, ".snp-problem-report-open").addEventListener("click", () => {
    clearTimeout(closeTimer);
    form.reset();
    setStatus("");
    send.disabled = false;
    dialog.showModal();
  });
  qs(container, ".snp-problem-report-cancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", (event) => {
    // Stay open until the server answers. The browser has already checked the email's format.
    event.preventDefault();
    const text = description.value.trim();
    // `required` lets a description of only spaces through.
    if (!text) {
      return;
    }
    send.disabled = true;
    setStatus(STRINGS.problemReport.sending);
    submitProblemReport(options, text, email.value.trim()).then(
      () => {
        setStatus(STRINGS.problemReport.sent);
        closeTimer = setTimeout(() => dialog.close(), SENT_CLOSE_DELAY_MS);
      },
      () => {
        setStatus(STRINGS.problemReport.failed, true);
        send.disabled = false;
      },
    );
  });
};
