import Listing from "../models/Listing.js";
import Category from "../models/Category.js";
import { esc, attach } from "./listingController.js";

const CITIES = [
  "dhaka",
  "chattogram",
  "chittagong",
  "khulna",
  "rajshahi",
  "sylhet",
  "barishal",
  "rangpur",
  "mymensingh",
  "cumilla",
  "narayanganj",
];

const STOP_WORDS = new Set(
  "i me my need want looking for a an the is are was were to of in at on with from by under below within max budget bdt taka tk please show find search get buy give recommend suggest list available any some cheap best good used new like refurbished second hand item items product products".split(
    " "
  )
);

const SELLER_RE =
  /\b(become a seller|become seller|register as (?:a )?seller|sign ?up as (?:a )?seller|seller account|seller application|seller registration|seller approval|approved seller|apply as (?:a )?seller|apply to sell|start selling|want to sell|how (?:do|can|to)(?: i)? sell|how (?:do|can|to)(?: i)? list|how (?:do|can|to)(?: i)? post|list (?:a|my) (?:product|item|phone|laptop)|post (?:an? )?(?:ad|listing)|sell (?:my|an?|old|used)|selling process|create a listing|open a shop|sell on bechedaw)\b/i;

const ORDER_PAYMENT_RE =
  /\b(track (?:my )?order|where is my order|my orders?|order status|order timeline|order history|cancel (?:my )?order|mark (?:as )?delivered|delivery|shipping|shipment|how does payment|payment work|how (?:do|can|to)(?: i)? pay|payment method|stripe|checkout|receipt|refund|leave a review|how to review|review (?:an? )?order)\b/i;

const PRODUCT_ACTION_RE =
  /\b(find|search|show me|recommend|suggest|looking for|looking to buy|want to buy|need (?:a|an|some)|want (?:a|an|some)|buy (?:a|an|some)|available|under|below|within|budget|for sale|price of)\b|\b\d[\d,]*\s*(?:bdt|taka|tk|৳)\b|৳\s*\d/i;

const GENERAL_RE =
  /^(?:hi|hello|hey|assalamu ?alaikum|salam|good (?:morning|afternoon|evening)|thanks|thank you|help|what is bechedaw|how does bechedaw work|about bechedaw|who are you)[\s!?.]*$/i;

function detectIntent(msg, categoryNames = []) {
  const m = msg.trim().toLowerCase();
  if (SELLER_RE.test(m)) return "seller";
  if (ORDER_PAYMENT_RE.test(m)) return "order_payment";
  if (GENERAL_RE.test(m)) return "general";
  if (PRODUCT_ACTION_RE.test(m)) return "product_search";
  const mentionsCity = CITIES.some((c) => m.includes(c));
  const mentionsCondition = /\b(like[- ]new|refurbished|second[- ]hand|used)\b/.test(m);
  const mentionsCategory = categoryNames.some((name) =>
    name
      .toLowerCase()
      .split(/\s+/)
      .some((w) => w.length > 3 && m.includes(w.replace(/s$/, "")))
  );
  if ((mentionsCity || mentionsCondition || mentionsCategory) && !/\bhow\b|\bwhy\b|\bwhat is\b/.test(m)) {
    return "product_search";
  }
  return "general";
}

function parseProductFilters(msg) {
  const m = msg.toLowerCase();
  let maxPrice = null;
  const budgetMatch = m.match(
    /(?:under|below|within|max(?:imum)?|budget(?: of)?)\s*(?:৳\s*)?([\d,]+)\s*(?:bdt|taka|tk|৳)?/
  );
  const currencyMatch = m.match(/(?:৳\s*([\d,]+)|([\d,]+)\s*(?:bdt|taka|tk|৳))/);
  if (budgetMatch) {
    maxPrice = parseInt(budgetMatch[1].replace(/,/g, ""), 10);
  } else if (currencyMatch) {
    const raw = currencyMatch[1] || currencyMatch[2];
    maxPrice = parseInt(raw.replace(/,/g, ""), 10);
  }

  let condition = null;
  if (m.includes("like new") || m.includes("like-new")) condition = "like-new";
  else if (m.includes("refurbished")) condition = "refurbished";
  else if (/\bnew\b/.test(m)) condition = "new";
  else if (m.includes("used") || m.includes("second hand") || m.includes("second-hand")) {
    condition = "used";
  }

  const cityHit = CITIES.find((c) => m.includes(c)) || null;
  const location = cityHit === "chittagong" ? "chattogram" : cityHit;

  const citySet = new Set(CITIES);
  const keywords = m
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !citySet.has(w) && !/^\d+$/.test(w));

  return { maxPrice, condition, location, keywords };
}

function buildFallbackAnswer(intent, message, safe, filters, catNames) {
  const catsLine = catNames.length ? catNames.join(", ") : "our marketplace categories";

  if (intent === "seller") {
    return [
      "Here's how to become a seller and list an item on Bechedaw.com:",
      "1. Register as a seller: Go to /sign-up?role=seller, select \"I want to Sell\", fill in your details and business/shop name, and create your account. (Already have a buyer account? Apply at /dashboard/user/become-seller with your business name and optional description or NID/document.)",
      "2. Wait for admin approval: New seller accounts start as \"pending\". Once an admin approves your application, listing creation unlocks.",
      "3. Create a listing: Open /dashboard/seller/listings/create and add the title, description, category, condition (new, like-new, used, or refurbished), price in BDT (৳), location, and product image(s), then click \"Submit for Approval\".",
      "4. Listing moderation: Every new listing starts as \"pending\" and becomes visible publicly only after admin approval.",
    ].join("\n");
  }

  if (intent === "order_payment") {
    const isTrack = /\b(track|where is my order|order status|order timeline|order history|delivery|shipping|shipment|cancel|review)\b/i.test(
      message
    );
    if (isTrack && !/\bpayment|pay|stripe|checkout|receipt\b/i.test(message)) {
      return [
        "Here's how to track and manage your order on Bechedaw.com:",
        "1. Go to /dashboard/user/orders while signed in.",
        "2. Click \"Details\" on your order to view the live status timeline: pending → confirmed → shipped → delivered.",
        "3. After payment is verified, the order is confirmed. Once the seller ships it, click \"Mark Delivered\" after receiving your item.",
        "4. You can leave a 1–5 star review on the order details page once it is delivered. Orders in \"pending\" or \"confirmed\" status can still be cancelled from the order actions.",
      ].join("\n");
    }
    return [
      "Here's how payment works on Bechedaw.com:",
      "1. Open an approved listing, enter your shipping address, and click \"Buy Now\".",
      "2. You're redirected to Stripe Checkout (card payment). The price is always pulled securely from the listing on the server.",
      "3. After paying, you return to /payment-success where Bechedaw verifies the payment server-side with Stripe, confirms your order, and marks the listing as sold.",
      "4. If you cancel during checkout, you return to /payment-cancel, stay logged in, and can retry payment later.",
      "5. After payment, track your order timeline under /dashboard/user/orders.",
    ].join("\n");
  }

  if (intent === "product_search") {
    if (safe.length) {
      const parts = [];
      if (filters.condition) parts.push(filters.condition);
      if (filters.maxPrice) parts.push(`under ৳${filters.maxPrice.toLocaleString()}`);
      if (filters.location) parts.push(`in ${filters.location}`);
      const label = parts.length ? ` (${parts.join(", ")})` : "";
      return `I found ${safe.length} approved listing(s) matching your request${label}:\n${safe
        .map(
          (l) =>
            `• ${l.title} — ৳${Number(l.price).toLocaleString()} (${l.condition}, ${l.location})`
        )
        .join("\n")}\nTap a card below to view full details.`;
    }
    const parts = [];
    if (filters.condition) parts.push(filters.condition);
    if (filters.keywords.length) parts.push(`"${filters.keywords.join(" ")}"`);
    if (filters.maxPrice) parts.push(`under ৳${filters.maxPrice.toLocaleString()}`);
    if (filters.location) parts.push(`in ${filters.location}`);
    const criteria = parts.length ? ` matching ${parts.join(", ")}` : "";
    return `I couldn't find any approved listings${criteria} right now, and I never invent products or prices. Try browsing ${catsLine} or loosening your price, condition, or location filter.`;
  }

  return `Assalamu alaikum! I'm Bechedaw Assistant. I can help you:\n• Find real approved listings (e.g. "Find a used iPhone under 30000 BDT in Dhaka")\n• Become a seller and submit listings for approval\n• Understand Stripe payments, checkout, and order tracking\nAvailable categories: ${catsLine}.`;
}

function buildSystemPrompt(intent, message, safe, catNames) {
  const facts = [
    "Platform: Bechedaw.com — Bangladeshi second-hand buy & sell marketplace.",
    `Categories currently in database: ${catNames.join(", ") || "none yet"}.`,
    "Real seller flow: Sign up at /sign-up?role=seller choosing \"I want to Sell\" with business/shop name (or apply from /dashboard/user/become-seller if already a buyer, with business name + optional description/NID). Seller accounts start as pending until admin approval. Once approved, create listings at /dashboard/seller/listings/create (title, description, category, condition: new/like-new/used/refurbished, price in BDT, location, images). New listings start as pending and go live publicly only after admin approval.",
    "Real payment flow: Click Buy Now on an approved listing → enter shipping address → pay by card via Stripe Checkout (price always comes from the database server-side) → redirected to /payment-success where payment is verified server-side, order is confirmed, and listing becomes sold. Cancelling returns to /payment-cancel with the user still logged in so they can retry.",
    "Real order tracking flow: Go to /dashboard/user/orders → Details to view timeline (pending → confirmed → shipped → delivered). Seller marks shipped; buyer marks delivered and can leave a 1–5 star review after delivery. Buyers can cancel pending/confirmed orders.",
    "Strict honesty rule: Never invent products, prices, policies, fees, commissions, delivery times, or features not listed above.",
  ].join("\n");

  if (intent === "product_search") {
    return `You are Bechedaw Assistant. Detected intent: product_search.\n${facts}\nUser message: "${message}"\nMatching approved listings from MongoDB (recommend ONLY from this JSON; if empty, say honestly no matching approved listings were found and suggest browsing categories or adjusting filters): ${JSON.stringify(safe)}\nReply concisely and helpfully in plain text.`;
  }

  return `You are Bechedaw Assistant. Detected intent: ${intent}.\n${facts}\nUser message: "${message}"\nIMPORTANT: The user is NOT asking for product recommendations. Do NOT mention, list, or recommend any products. Answer their question directly and concisely (use numbered steps for how-to questions) using only the real platform facts above.`;
}

export async function chat(req, res) {
  try {
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ message: "Message is required" });

    const cats = await Category.find({ isActive: { $ne: false } }).select("name").lean();
    const catNames = cats.map((c) => c.name);
    const intent = detectIntent(message, catNames);

    let attached = [];
    let safe = [];
    let filters = { maxPrice: null, condition: null, location: null, keywords: [] };

    // Only query MongoDB listings when the user explicitly wants to find/buy a product
    if (intent === "product_search") {
      filters = parseProductFilters(message);
      const query = { status: "approved" };
      if (filters.condition) query.condition = filters.condition;
      if (filters.location) query.location = { $regex: esc(filters.location), $options: "i" };
      if (filters.maxPrice != null && !Number.isNaN(filters.maxPrice)) {
        query.price = { $lte: filters.maxPrice };
      }
      if (filters.keywords.length) {
        query.$and = filters.keywords.map((k) => {
          const term = k.replace(/s$/, "");
          const matchedCatIds = cats
            .filter((c) => c.name.toLowerCase().includes(term))
            .map((c) => String(c._id));
          const orClauses = [
            { title: { $regex: esc(k), $options: "i" } },
            { description: { $regex: esc(k), $options: "i" } },
          ];
          if (matchedCatIds.length) {
            orClauses.push({ categoryId: { $in: matchedCatIds } });
          }
          return { $or: orClauses };
        });
      }
      const listings = await Listing.find(query).sort({ views: -1, createdAt: -1 }).limit(6).lean();
      attached = await attach(listings);
      safe = attached.map((l) => ({
        id: l.id,
        title: l.title,
        price: l.price,
        condition: l.condition,
        location: l.location,
        category: l.category?.name || null,
        url: `/listings/${l.id}`,
      }));
    }

    let answer = "";
    const key = process.env.GEMINI_API_KEY;
    if (key) {
      try {
        const prompt = buildSystemPrompt(intent, message, safe, catNames);
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-2.0-flash"}:generateContent?key=${key}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          }
        );
        const data = await r.json();
        answer = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("").trim() || "";
      } catch (e) {
        console.error("Gemini failed", e.message);
      }
    }

    if (!answer) {
      answer = buildFallbackAnswer(intent, message, safe, filters, catNames);
    }

    res.json({ answer, listings: intent === "product_search" ? attached : [], categories: cats, intent });
  } catch (e) {
    console.error(e);
    res.status(500).json({
      message: "Assistant temporarily unavailable",
      answer: "Sorry, the assistant is busy. Please browse listings directly.",
    });
  }
}
