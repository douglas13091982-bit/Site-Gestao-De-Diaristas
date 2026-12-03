import { z } from "zod";

export const paymentEmailSchema = z.string().trim().max(255).email();
