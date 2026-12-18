import { qs } from "@core/dom.js";
import { PROBLEM_REPORT_HTML, wireProblemReport } from "@core/problem-report.js";
import { STRINGS } from "@core/strings.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const OPTIONS = {
  serverBase: "https://server.example/",
  clientSecret: "secret",
  getUserId: () => "694abfeb1cf11f4a71d32027",
  clientType: "userscript" as const,
  version: "1.2.3",
};

// jsdom has no showModal/close.
const showModal = vi.fn();
const close = vi.fn();
HTMLDialogElement.prototype.showModal = showModal;
HTMLDialogElement.prototype.close = close;

let container: HTMLElement;
let fetchMock: ReturnType<typeof vi.fn>;

/** Fills the form and submits it, then lets the pending request settle. */
const submit = async (description: string, email = ""): Promise<void> => {
  qs<HTMLTextAreaElement>(container, '[name="description"]').value = description;
  qs<HTMLInputElement>(container, '[name="email"]').value = email;
  qs(container, "form").dispatchEvent(new Event("submit", { cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  showModal.mockClear();
  close.mockClear();
  fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  container.innerHTML = PROBLEM_REPORT_HTML;
  document.body.appendChild(container);
  wireProblemReport(container, OPTIONS);
});

afterEach(() => {
  container.remove();
  vi.unstubAllGlobals();
});

describe("wireProblemReport", () => {
  it("opens the dialog when the button is clicked", () => {
    qs<HTMLButtonElement>(container, ".snp-problem-report-open").click();
    expect(showModal).toHaveBeenCalledOnce();
  });

  it("closes the dialog on cancel without sending", () => {
    qs<HTMLButtonElement>(container, ".snp-problem-report-cancel").click();
    expect(close).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the trimmed description, email, user id and client to /api/problem-report", async () => {
    await submit("  it broke  ", " me@example.com ");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://server.example/api/problem-report",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer secret" },
        body: JSON.stringify({
          description: "it broke",
          email: "me@example.com",
          userId: "694abfeb1cf11f4a71d32027",
          clientType: "userscript",
          version: "1.2.3",
        }),
      }),
    );
    expect(qs(container, ".snp-problem-report-status").textContent).toBe(
      STRINGS.problemReport.sent,
    );
  });

  it("leaves the email out when none is given", async () => {
    await submit("it broke");
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as Record<string, unknown>;
    expect(body).not.toHaveProperty("email");
  });

  it("does not send a description of only spaces", async () => {
    await submit("   ");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows an error and lets the user retry when the server refuses", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await submit("it broke");
    const status = qs(container, ".snp-problem-report-status");
    expect(status.textContent).toBe(STRINGS.problemReport.failed);
    expect(status.classList.contains("error")).toBe(true);
    expect(qs<HTMLButtonElement>(container, ".snp-problem-report-send").disabled).toBe(false);
  });

  it("a send's delayed close does not shut a dialog that was reopened", async () => {
    vi.useFakeTimers();
    qs<HTMLTextAreaElement>(container, '[name="description"]').value = "it broke";
    qs(container, "form").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    qs<HTMLButtonElement>(container, ".snp-problem-report-open").click();
    await vi.advanceTimersByTimeAsync(5000);
    expect(close).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
