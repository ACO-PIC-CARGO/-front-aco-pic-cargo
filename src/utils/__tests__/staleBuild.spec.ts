import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Swal from "sweetalert2";

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(async () => ({ isConfirmed: false })), isVisible: vi.fn(() => false), showLoading: vi.fn() },
}));

const failedChunkLoad = () => new Event("vite:preloadError", { cancelable: true });
const NOW = Date.parse("2026-11-10T14:00:00Z");
const reload = vi.fn();

// Cada recarga vuelve a cargar el módulo, como hace el navegador.
const failAfterPageLoad = async (now: number) => {
  vi.resetModules();
  const page = await import("@/utils/staleBuild");
  const event = failedChunkLoad();
  page.reloadIntoNewBuild(event, now, reload);
  return { event, page };
};

const useUpEveryReload = async () => {
  await failAfterPageLoad(NOW);
  await failAfterPageLoad(NOW + 1_000);
  await failAfterPageLoad(NOW + 7_000);
  vi.runAllTimers();
  reload.mockClear();
  vi.mocked(Swal.fire).mockClear();
};

describe("a screen whose files belong to a build replaced by a deploy", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  test("reloads the page at once and keeps the error from surfacing", async () => {
    const { event, page } = await failAfterPageLoad(NOW);

    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(page.isReloadingIntoNewBuild()).toBe(true);
    expect(Swal.fire).not.toHaveBeenCalled();
  });

  test("the other files of the same screen share that reload", async () => {
    const { page } = await failAfterPageLoad(NOW);
    const second = failedChunkLoad();

    page.reloadIntoNewBuild(second, NOW + 5, reload);

    expect(second.defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("a second failure tells the user and waits for the deploy to finish before reloading", async () => {
    await failAfterPageLoad(NOW);
    const { event } = await failAfterPageLoad(NOW + 1_000);

    expect(event.defaultPrevented).toBe(true);
    expect(Swal.fire).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  test("after three reloads it stops, lets the error surface and offers to try again", async () => {
    await useUpEveryReload();

    const { event } = await failAfterPageLoad(NOW + 23_000);
    vi.runAllTimers();

    expect(event.defaultPrevented).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ confirmButtonText: "Volver a intentar" }));
  });

  test("trying again reloads the page", async () => {
    await useUpEveryReload();
    vi.mocked(Swal.fire).mockResolvedValueOnce({ isConfirmed: true } as Awaited<ReturnType<typeof Swal.fire>>);

    await failAfterPageLoad(NOW + 23_000);
    await vi.runAllTimersAsync();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("reloads at once again for a later deploy", async () => {
    await failAfterPageLoad(NOW);

    await failAfterPageLoad(NOW + 61_000);

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
