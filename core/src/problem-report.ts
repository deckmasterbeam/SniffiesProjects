import type { ProblemReportOptions } from "@core/contracts.js";
import PROBLEM_REPORT_CSS from "@core/problem-report.css";
import RAW_PROBLEM_REPORT_HTML from "@core/problem-report.html";
import { render, STRINGS } from "@core/strings.js";

// Empty while the feature is off, so the panel shows no button.
const PROBLEM_REPORT_HTML = __PROBLEM_REPORT_ENABLED__ ? render(RAW_PROBLEM_REPORT_HTML) : "";

const SENT_CLOSE_DELAY_MS = 1200;

export { PROBLEM_REPORT_CSS, PROBLEM_REPORT_HTML };

/**
 * Sends a problem report to the server.
 *
 * @param options - Where to send it and which client it is from.
 * @param description - What went wrong, already trimmed and not empty.
 * @param email - Where to follow up, or "" for no contact address.
 * @returns Resolves once the server accepts the report. Rejects if it is not configured or refuses it.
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
 * Makes the "Report a problem" button open its dialog, and the dialog send the report.
 * Does nothing when `container` holds no button, which is the case while the feature is off.
 *
 * @param container - Element holding `PROBLEM_REPORT_HTML`.
 * @param options - Where to send reports and which client they are from.
 * @returns None
 */
export const wireProblemReport = (container: Element, options: ProblemReportOptions): void => {
  if (!container.querySelector("dialog")) {
    return;
  }
  const q = <T extends Element>(selector: string): T => container.querySelector<T>(selector)!;
  const dialog = q<HTMLDialogElement>("dialog");
  const form = q<HTMLFormElement>("form");
  const description = q<HTMLTextAreaElement>('[name="description"]');
  const email = q<HTMLInputElement>('[name="email"]');
  const status = q<HTMLElement>(".snp-problem-report-status");
  const send = q<HTMLButtonElement>(".snp-problem-report-send");

  const setStatus = (text: string, isError = false): void => {
    status.textContent = text;
    status.classList.toggle("error", isError);
  };

  q(".snp-problem-report-open").addEventListener("click", () => {
    form.reset();
    setStatus("");
    send.disabled = false;
    dialog.showModal();
  });
  q(".snp-problem-report-cancel").addEventListener("click", () => dialog.close());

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
        setTimeout(() => dialog.close(), SENT_CLOSE_DELAY_MS);
      },
      () => {
        setStatus(STRINGS.problemReport.failed, true);
        send.disabled = false;
      },
    );
  });
};
