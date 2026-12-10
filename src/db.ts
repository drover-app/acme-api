export const db = {
  orders: {
    list: async () => [{ id: "ord_1042", customerId: "cus_88", total: 129.5 }],
    create: async (o: unknown) => ({ id: "ord_1043", ...(o as object) }),
  },
};
