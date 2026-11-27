export const SITE = {
  name: "Montador de Aulas",
  owner: "Professor Robson Cordeiro dos Santos",
  full: "Montador de Aulas do Professor Robson Cordeiro dos Santos",
  /** Link de checkout (Hotmart, Kiwify, Mercado Pago, WhatsApp...). Defina NEXT_PUBLIC_CHECKOUT_URL. */
  checkoutUrl: process.env.NEXT_PUBLIC_CHECKOUT_URL || "",
  /** Texto do preço, ex.: "R$ 97,00". Defina NEXT_PUBLIC_PRICE_LABEL. */
  priceLabel: process.env.NEXT_PUBLIC_PRICE_LABEL || "",
};
