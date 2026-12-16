// Synthetic demo data only. Creates demo@example.com / demo-password-1 with a few months of fake spending.
import bcrypt from "bcryptjs";
import { DEFAULT_CATEGORIES } from "@fin/shared";
import { PrismaClient } from "@prisma/client";
import { normalizeMerchant } from "../src/services/merchant";
import { withDedupeHashes } from "../src/services/importer/csv";

const prisma = new PrismaClient();

async function main() {
  await prisma.user.deleteMany({ where: { email: "demo@example.com" } });
  const user = await prisma.user.create({
    data: {
      email: "demo@example.com",
      name: "Demo",
      passwordHash: await bcrypt.hash("demo-password-1", 12),
      categories: { create: DEFAULT_CATEGORIES.map((c) => ({ name: c.name, icon: c.icon, isIncome: c.isIncome ?? false })) },
    },
    include: { categories: true },
  });
  const cat = (n: string) => user.categories.find((c) => c.name === n)!.id;
  const account = await prisma.account.create({ data: { userId: user.id, name: "Demo Savings", type: "BANK" } });

  const raw: { d: string; desc: string; amt: number; cat: string }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const ym = `${m.getUTCFullYear()}-${String(m.getUTCMonth() + 1).padStart(2, "0")}`;
    raw.push({ d: `${ym}-01`, desc: "SALARY ACME CORP", amt: 8500000, cat: "Salary" });
    raw.push({ d: `${ym}-03`, desc: "UPI/NETFLIX COM", amt: -(i === 0 ? 79900 : 64900), cat: "Subscriptions" });
    raw.push({ d: `${ym}-05`, desc: "UPI/SPOTIFY INDIA", amt: -11900, cat: "Subscriptions" });
    raw.push({ d: `${ym}-07`, desc: "RENT TRANSFER LANDLORD", amt: -1800000, cat: "Rent & Housing" });
    raw.push({ d: `${ym}-10`, desc: "POS BIGBASKET GROCERIES", amt: -(420000 + i * 15000), cat: "Groceries" });
    raw.push({ d: `${ym}-15`, desc: "UPI/SWIGGY ORDER", amt: -(95000 + i * 8000), cat: "Food & Dining" });
    raw.push({ d: `${ym}-20`, desc: "UPI/UBER TRIP", amt: -(60000 + i * 5000), cat: "Transport" });
  }
  const rows = withDedupeHashes(account.id, raw.map((r) => ({ date: r.d, description: r.desc, merchant: normalizeMerchant(r.desc), amountPaise: r.amt })));
  await prisma.transaction.createMany({
    data: rows.map((r, i) => ({
      userId: user.id,
      accountId: account.id,
      date: new Date(`${r.date}T00:00:00Z`),
      description: r.description,
      merchant: r.merchant,
      amountPaise: r.amountPaise,
      categoryId: cat(raw[i].cat),
      dedupeHash: r.dedupeHash,
    })),
  });
  console.log("Seeded demo@example.com / demo-password-1");
}

main().finally(() => prisma.$disconnect());
