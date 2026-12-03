import { describe, expect, it } from "vitest";
import { getPaidBookingWhatsApp } from "./booking-contact";

describe("getPaidBookingWhatsApp", () => {
  it.each(["pending", "in_process", "rejected", "failed", null])(
    "withholds the WhatsApp link when payment is %s",
    (status) => expect(getPaidBookingWhatsApp(status, "47912345678")).toBeNull(),
  );

  it.each(["(47) 91234-5678", "+55 (47) 91234-5678"])(
    "creates the same contact link for paid bookings with phone %s",
    (phone) => expect(getPaidBookingWhatsApp("paid", phone)).toBe("https://wa.me/5547912345678"),
  );

  it("withholds the link when no valid number is available", () => {
    expect(getPaidBookingWhatsApp("paid", null)).toBeNull();
    expect(getPaidBookingWhatsApp("paid", "000")).toBeNull();
  });
});
