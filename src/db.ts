const invoices = [
  { id: "inv_2001", orderId: "ord_1042", customerId: "cus_88", total: 129.5, status: "paid" },
  { id: "inv_2002", orderId: "ord_1043", customerId: "cus_91", total: 48, status: "open" },
];

export const db = {
  orders: {
    list: async () => [{ id: "ord_1042", customerId: "cus_88", total: 129.5 }],
    create: async (o: unknown) => ({ id: "ord_1043", ...(o as object) }),
  },
  invoices: {
    list: async () => invoices,
    get: async (id: string) => invoices.find((i) => i.id === id),
  },
};
