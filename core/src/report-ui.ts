import type { ReportFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import REPORT_MODAL_CSS from "@core/report-modal.css";
import RAW_REPORT_MODAL_HTML from "@core/report-modal.html";
import { STRINGS, render } from "@core/strings.js";

const REPORT_MODAL_HTML = render(RAW_REPORT_MODAL_HTML);

export { REPORT_MODAL_CSS, REPORT_MODAL_HTML };
export type { ReportFormContract };

export interface ReportModalHandle {
  open: () => void;
  close: () => void;
}

export const wireReportModal = (
  container: Element,
  options: ReportFormContract,
): ReportModalHandle => {
  const backdrop = qs<HTMLElement>(container, "#snp-report-backdrop");
  const messageField = qs<HTMLTextAreaElement>(container, "#snp-report-message");
  const statusEl = qs<HTMLElement>(container, "#snp-report-status");
  const cancelBtn = qs<HTMLButtonElement>(container, "#snp-report-cancel");
  const submitBtn = qs<HTMLButtonElement>(container, "#snp-report-submit");

  backdrop.style.display = "none";

  const setStatus = (text: string, isError = false): void => {
    statusEl.textContent = text;
    statusEl.classList.toggle("error", isError);
  };

  let generation = 0;

  const close = (): void => {
    backdrop.style.display = "none";
    messageField.value = "";
    setStatus("");
    submitBtn.disabled = false;
  };

  const open = (): void => {
    generation += 1;
    backdrop.style.display = "flex";
    setStatus("");
    submitBtn.disabled = false;
    messageField.focus();
  };

  cancelBtn.addEventListener("click", () => {
    options.onCancel?.();
    close();
  });

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      options.onCancel?.();
      close();
    }
  });

  submitBtn.addEventListener("click", () => {
    const submittedGeneration = generation;
    submitBtn.disabled = true;
    setStatus(STRINGS.report.submitting);
    Promise.resolve(options.onSubmit(messageField.value.trim()))
      .then(() => {
        if (generation !== submittedGeneration) {
          return;
        }
        setStatus(STRINGS.report.submitted);
        setTimeout(close, 1200);
      })
      .catch(() => {
        if (generation !== submittedGeneration) {
          return;
        }
        setStatus(STRINGS.report.failed, true);
        submitBtn.disabled = false;
      });
  });

  return { open, close };
};
