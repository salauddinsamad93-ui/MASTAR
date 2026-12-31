import type { LucideIcon } from 'lucide-react';
import { Ban, CheckCircle2, Cookie, FileLock2, Lock, Scale, ShieldCheck, Truck } from 'lucide-react';

export interface PolicySectionItem {
  icon: LucideIcon;
  iconTint: string;
  enTitle: string;
  bnTitle: string;
  enBody: string;
  bnBody: string;
}

export const SELLER_TERMS_SECTIONS: PolicySectionItem[] = [
  {
    icon: CheckCircle2,
    iconTint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    enTitle: '1. Authenticity & Product Quality Guarantee',
    bnTitle: '১. পণ্যের আসল মান ও সঠিক তথ্যের নিশ্চয়তা',
    enBody:
      'Sellers must list only genuine, accurately described products. Product photos, prices, specifications, warranties, and stock quantities must honestly reflect the physical item delivered to buyers. Misleading listings, bait-and-switch tactics, or shipping expired/defective goods as new are strictly prohibited.',
    bnBody:
      'সেলারদের অবশ্যই আসল এবং সঠিক তথ্যসহ পণ্য লিস্ট করতে হবে। পণ্যের ছবি, দাম, বিবরণ, ওয়ারেন্টি এবং স্টক সংখ্যা ক্রেতার কাছে পাঠানো আসল পণ্যের সাথে মিল থাকতে হবে। ভুয়া ছবি, প্রতারণামূলক বিজ্ঞাপন বা নষ্ট/মেয়াদোত্তীর্ণ পণ্য নতুন বলে পাঠানো সম্পূর্ণ নিষিদ্ধ।',
  },
  {
    icon: Ban,
    iconTint: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    enTitle: '2. Strictly Prohibited & Illegal Items Policy',
    bnTitle: '২. নিষিদ্ধ, নকল ও অবৈধ পণ্য নীতিমালা',
    enBody:
      'Listing or selling counterfeit, pirated, stolen, or trademark-infringing goods is strictly forbidden. You may not sell illegal drugs, narcotics, weapons, explosives, hazardous materials, prescription-only pharmaceuticals without authorization, adult/explicit items, or any goods banned under Bangladesh law.',
    bnBody:
      'নকল, চোরাই, কপিরাইট-লঙ্ঘনকারী বা ব্র্যান্ড নকল পণ্য বিক্রি সম্পূর্ণ নিষিদ্ধ। মাদকদ্রব্য, অস্ত্র, বিস্ফোরক, ঝুঁকিপূর্ণ রাসায়নিক, অনুমোদনহীন প্রেসক্রিপশন ওষুধ, অশ্লীল সামগ্রী বা বাংলাদেশের আইনে নিষিদ্ধ কোনো পণ্য দোকানে যোগ করা যাবে না।',
  },
  {
    icon: Truck,
    iconTint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    enTitle: '3. Honest Pricing, Delivery & Order Fulfillment',
    bnTitle: '৩. স্বচ্ছ মূল্য, ডেলিভারি ও অর্ডার পালন',
    enBody:
      'Sellers must clearly state product prices, inside/outside Dhaka delivery charges, and valid promo discounts before checkout. Confirmed orders must be packed safely and dispatched promptly. Sellers may not manipulate or delete genuine customer product reviews or fabricate fake orders/reviews.',
    bnBody:
      'চেকআউটের আগেই পণ্যের দাম এবং ঢাকা ও ঢাকার বাইরের ডেলিভারি চার্জ স্পষ্টভাবে উল্লেখ করতে হবে। কনফার্মড অর্ডার সঠিকভাবে প্যাক করে দ্রুত ডেলিভারি দিতে হবে। ক্রেতাদের আসল রিভিউ পরিবর্তন বা মুছে ফেলা কিংবা ভুয়া রিভিউ তৈরি করা সম্পূর্ণ নিষিদ্ধ।',
  },
  {
    icon: Lock,
    iconTint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    enTitle: '4. Customer Data Privacy & Anti-Spam Protection',
    bnTitle: '৪. ক্রেতার ব্যক্তিগত তথ্যের গোপনীয়তা (Privacy Policy)',
    enBody:
      'Customer names, phone numbers, delivery addresses, emails, and transaction records collected through your storefront may ONLY be used to fulfill orders, arrange courier delivery, and provide customer support. Selling, leaking, publishing, or using buyer phone numbers for unsolicited spam or harassment is a serious violation.',
    bnBody:
      'দোকানের মাধ্যমে সংগৃহীত ক্রেতার নাম, ফোন নম্বর, ডেলিভারি ঠিকানা এবং অর্ডার তথ্য শুধুমাত্র অর্ডার ডেলিভারি ও কাস্টমার সাপোর্টের কাজে ব্যবহার করা যাবে। ক্রেতার তথ্য বিক্রি করা, ফাঁস করা বা অনাকাঙ্ক্ষিত স্প্যাম/হয়রানির কাজে ব্যবহার করা গুরুতর অপরাধ হিসেবে গণ্য হবে।',
  },
  {
    icon: Scale,
    iconTint: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300',
    enTitle: '5. Seller Legal & Financial Liability',
    bnTitle: '৫. সেলারের আইনি ও আর্থিক দায়বদ্ধতা',
    enBody:
      'Each seller operates as an independent merchant of record and bears sole legal, tax/VAT, warranty, refund, and consumer-rights responsibility for all products sold and orders fulfilled through their MASTAR store. MASTAR acts strictly as a software technology provider and reserves the right to suspend or terminate any store that violates these terms.',
    bnBody:
      'প্রতিটি সেলার স্বাধীন ব্যবসায়ী হিসেবে নিজ দোকানের সব পণ্য, ট্যাক্স/ভ্যাট, ওয়ারেন্টি, রিফান্ড ও ভোক্তা অধিকার সংক্রান্ত সম্পূর্ণ আইনি ও আর্থিক দায়ভার বহন করবেন। MASTAR কেবল সফটওয়্যার প্ল্যাটফর্ম প্রদানকারী হিসেবে কাজ করে এবং নীতিমালা ভঙ্গকারী যেকোনো দোকান স্থগিত বা বন্ধ করার অধিকার সংরক্ষণ করে।',
  },
];

export const PRIVACY_SECTIONS: PolicySectionItem[] = [
  {
    icon: Lock,
    iconTint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    enTitle: '1. Information We Collect',
    bnTitle: '১. আমরা যে তথ্য সংগ্রহ করি',
    enBody:
      'We collect account credentials (email, encrypted password hash), store configuration (name, logo, delivery rates, payment instructions), and operational records (products, orders, customer messages, and subscription requests) needed to operate your merchant workspace.',
    bnBody:
      'আপনার মার্চেন্ট ওয়ার্কস্পেস পরিচালনার জন্য আমরা অ্যাকাউন্ট তথ্য (ইমেইল, এনক্রিপ্টেড পাসওয়ার্ড), স্টোর সেটিংস (নাম, লোগো, ডেলিভারি চার্জ, পেমেন্ট নির্দেশনা) এবং অপারেশনাল রেকর্ড (পণ্য, অর্ডার, মেসেজ ও সাবস্ক্রিপশন রিকোয়েস্ট) সংরক্ষণ করি।',
  },
  {
    icon: ShieldCheck,
    iconTint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    enTitle: '2. How We Use & Protect Data',
    bnTitle: '২. তথ্য ব্যবহার ও নিরাপত্তা',
    enBody:
      'Your store data is strictly isolated per tenant and used solely to deliver, maintain, and support the MASTAR platform. All connections use HTTPS/TLS encryption, and passwords are never stored in plain text. We do not sell merchant or buyer data to third parties.',
    bnBody:
      'প্রতিটি স্টোরের ডেটা আলাদাভাবে সংরক্ষিত থাকে এবং শুধুমাত্র MASTAR প্ল্যাটফর্ম পরিচালনা ও সাপোর্টের জন্য ব্যবহৃত হয়। সব কানেকশন HTTPS/TLS দ্বারা সুরক্ষিত এবং পাসওয়ার্ড কখনো প্লেইন টেক্সটে সংরক্ষণ করা হয় না।',
  },
  {
    icon: FileLock2,
    iconTint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    enTitle: '3. Data Portability & Deletion',
    bnTitle: '৩. ডেটা এক্সপোর্ট ও অ্যাকাউন্ট মুছে ফেলা',
    enBody:
      'Merchants retain full ownership of their product catalog, customer directory, and order history. You can export your store data in JSON or CSV format anytime from Account Settings, or request permanent account and store deletion.',
    bnBody:
      'মার্চেন্টরা তাদের পণ্য, ক্রেতার তালিকা এবং অর্ডারের তথ্যের সম্পূর্ণ মালিকানা সংরক্ষণ করেন। অ্যাকাউন্ট সেটিংস থেকে যেকোনো সময় JSON বা CSV ফরম্যাটে ডেটা ডাউনলোড বা অ্যাকাউন্ট ডিলিট করার অনুরোধ করতে পারবেন।',
  },
];

export const DPA_SECTIONS: PolicySectionItem[] = [
  {
    icon: ShieldCheck,
    iconTint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    enTitle: '1. Roles & Scope',
    bnTitle: '১. ভূমিকা ও পরিধি',
    enBody:
      'For customer order data collected on your storefront, you (the Merchant) act as the Data Controller and MASTAR acts as the Data Processor. MASTAR processes buyer data strictly on your documented instructions to provide storefront, order, and notification functionality.',
    bnBody:
      'আপনার স্টোরফ্রন্টে সংগৃহীত ক্রেতার তথ্যের ক্ষেত্রে আপনি (মার্চেন্ট) ডেটা কন্ট্রোলার এবং MASTAR ডেটা প্রসেসর হিসেবে কাজ করে। MASTAR কেবল স্টোরফ্রন্ট, অর্ডার এবং নোটিফিকেশন সেবা প্রদানের জন্য তথ্য প্রক্রিয়া করে।',
  },
  {
    icon: Lock,
    iconTint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    enTitle: '2. Security Measures & Breach Notice',
    bnTitle: '২. নিরাপত্তা ব্যবস্থা ও ব্রিচ নোটিশ',
    enBody:
      'MASTAR enforces row-level multi-tenant isolation, encrypted transport, role-scoped server keys, and audit-ready access controls. If we become aware of a confirmed security incident impacting your store data, we will notify you without undue delay via your registered email.',
    bnBody:
      'MASTAR মাল্টি-টেন্যান্ট আইসোলেশন, এনক্রিপ্টেড ট্রান্সপোর্ট ও সুরক্ষিত অ্যাক্সেস কন্ট্রোল অনুসরণ করে। কোনো নিরাপত্তা ঘটনা আপনার স্টোরের ডেটাকে প্রভাবিত করলে নিবন্ধিত ইমেইলে দ্রুত জানানো হবে।',
  },
  {
    icon: FileLock2,
    iconTint: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300',
    enTitle: '3. Sub-processors & Retention',
    bnTitle: '৩. সাব-প্রসেসর ও ডেটা সংরক্ষণ',
    enBody:
      'We rely on trusted cloud infrastructure providers for hosting, managed database storage, and email delivery. Upon verified store deletion request, active operational records are scheduled for removal from primary systems in line with legal retention obligations.',
    bnBody:
      'হোস্টিং, ডেটাবেজ এবং ইমেইল ডেলিভারির জন্য আমরা বিশ্বস্ত ক্লাউড অবকাঠামো ব্যবহার করি। যাচাইকৃত স্টোর ডিলিট অনুরোধের পর আইনি বাধ্যবাধকতা অনুযায়ী সক্রিয় ডেটা মুছে ফেলার ব্যবস্থা নেওয়া হয়।',
  },
];

export const AUP_SECTIONS: PolicySectionItem[] = [
  {
    icon: Ban,
    iconTint: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    enTitle: '1. Prohibited Commerce & Content',
    bnTitle: '১. নিষিদ্ধ ব্যবসা ও কনটেন্ট',
    enBody:
      'You may not use MASTAR to sell illegal, counterfeit, hazardous, or regulated goods prohibited under Bangladesh law, nor distribute phishing links, malware, or deceptive promotions.',
    bnBody:
      'বাংলাদেশের আইনে নিষিদ্ধ, নকল বা ঝুঁকিপূর্ণ পণ্য বিক্রি কিংবা ফিশিং, ম্যালওয়্যার বা প্রতারণামূলক প্রচারণার জন্য MASTAR ব্যবহার করা যাবে না।',
  },
  {
    icon: ShieldCheck,
    iconTint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    enTitle: '2. Platform Integrity & Fair Use',
    bnTitle: '২. প্ল্যাটফর্মের নিরাপত্তা ও ন্যায্য ব্যবহার',
    enBody:
      'Automated scraping, credential stuffing, denial-of-service attempts, bypassing subscription limits, or probing other tenants’ data are strictly prohibited and result in immediate suspension.',
    bnBody:
      'স্বয়ংক্রিয় স্ক্র্যাপিং, অননুমোদিত অ্যাক্সেস চেষ্টা, সার্ভারে অতিরিক্ত চাপ সৃষ্টি করা বা অন্য স্টোরের ডেটা দেখার চেষ্টা সম্পূর্ণ নিষিদ্ধ।',
  },
];

export const COOKIE_SECTIONS: PolicySectionItem[] = [
  {
    icon: Cookie,
    iconTint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    enTitle: '1. Essential Storage Only by Default',
    bnTitle: '১. শুধুমাত্র প্রয়োজনীয় স্টোরেজ',
    enBody:
      'MASTAR uses browser local storage and essential session tokens strictly to keep you signed in, remember your selected language (EN/BN), and preserve your Light/Dark theme preference.',
    bnBody:
      'লগইন সেশন ধরে রাখতে, আপনার ভাষা (EN/BN) এবং লাইট/ডার্ক থিম পছন্দ মনে রাখতে MASTAR শুধুমাত্র প্রয়োজনীয় ব্রাউজার স্টোরেজ ব্যবহার করে।',
  },
  {
    icon: Lock,
    iconTint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    enTitle: '2. Merchant-Configured Pixels',
    bnTitle: '২. মার্চেন্ট-নিয়ন্ত্রিত পিক্সেল',
    enBody:
      'On individual merchant storefronts, marketing cookies (Meta Pixel, TikTok Pixel, GA4) load only when a merchant explicitly configures their own tracking ID in Store Settings. MASTAR marketing pages do not run third-party ad trackers.',
    bnBody:
      'ব্যক্তিগত স্টোরফ্রন্টে মার্কেটিং পিক্সেল (Meta, TikTok, GA4) শুধুমাত্র তখনই লোড হয় যখন সেলার নিজে সেটি সেটিংসে যুক্ত করেন। MASTAR মার্কেটিং পেজে কোনো থার্ড-পার্টি অ্যাড ট্র্যাকার নেই।',
  },
];
