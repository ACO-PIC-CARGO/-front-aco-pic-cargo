import { beforeEach, describe, expect, test, vi } from "vitest";
import Swal from "sweetalert2";
import { request } from "@/utils/request";
import { reversarCotizacion } from "@/utils/reversarCotizacion";

vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn() } }));
vi.mock("@/utils/request", () => ({ request: vi.fn() }));

const sentUrl = () => vi.mocked(request).mock.calls[0]![0].url as string;

describe("reversing an approved quote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
    vi.mocked(request).mockResolvedValue({ estadoflag: true, mensaje: "ok", tipomensaje: "", data: [] } as never);
  });

  test("a Pricing quote goes to Pricing's reversal", async () => {
    expect(await reversarCotizacion(15376, "15376-P")).toBe(true);

    expect(sentUrl()).toMatch(/reversar_cotizacion$/);
    expect(vi.mocked(request).mock.calls[0]![0].data).toEqual({ id_quote: 15376 });
  });

  test("an Aduanas quote goes to its own reversal route", async () => {
    expect(await reversarCotizacion(50, "12-A", "aduana_quote_reverse/50")).toBe(true);

    expect(sentUrl()).toMatch(/aduana_quote_reverse\/50$/);
  });

  test("the confirmation names the Aduanas quote that is reversed with a consolidated Pricing quote", async () => {
    await reversarCotizacion(15376, "15376-P", undefined, "12-A");

    expect(vi.mocked(Swal.fire).mock.calls[0]![0]).toMatchObject({
      html: expect.stringContaining("La cotización de Aduanas <b>12-A</b>, consolidada con ella, también quedará sin aprobar."),
    });
  });

  test("nothing is sent when the user does not confirm", async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);

    expect(await reversarCotizacion(50, "12-A", "aduana_quote_reverse/50")).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });
});
