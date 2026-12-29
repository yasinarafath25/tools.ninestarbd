# tools.ninestarbd.com চালু করার ধাপ
এই ধাপগুলো এখনো আসল অ্যাকাউন্টে চালানো হয়নি। কোনো পাসওয়ার্ড বা secret key চ্যাটে, ইমেইলে বা GitHub-এ দেবেন না; শুধু Vercel-এর ঘরে বসাবেন।

## ১. GitHub
Repository > Settings > General > নিচে Danger Zone > Change visibility > **Private**।

## ২. Supabase
1. SQL Editor খুলে `docs/supabase-setup.sql` ফাইলের পুরো লেখা বসিয়ে **Run** চাপুন। একবারই চালাবেন, নতুন খালি প্রজেক্টে।
2. Authentication > URL Configuration > Site URL: `https://tools.ninestarbd.com`
3. Storage > New bucket: নাম `report-files`, **Public bucket বন্ধ**।
4. Project Settings > Database > SSL Configuration থেকে সার্টিফিকেট নামান।

## ৩. Vercel
Add New > Project > repository বেছে নিন। Deploy চাপার আগে Environment Variables-এ বসান:

| নাম | মান |
|---|---|
| `APP_ENV` | `production` |
| `APP_URL` | `https://tools.ninestarbd.com` |
| `WORKER_ENABLED` | `false` |
| `TRUSTED_IP_HEADER` | `x-real-ip` |
| `DATABASE_URL` | Supabase > Connect > Transaction pooler-এর ঠিকানা, নিজের ডাটাবেস পাসওয়ার্ডসহ |
| `DATABASE_CA_CERT` | নামানো সার্টিফিকেট ফাইলের পুরো লেখা |
| `SUPABASE_URL` | Supabase > Project Settings > API-র Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | API Keys-এর publishable key |
| `SUPABASE_SECRET_KEY` | API Keys-এর secret key |
| `TOKEN_HASH_SECRET` | নতুন এলোমেলো লেখা (নিচের কমান্ড) |
| `CRON_SECRET` | আরেকটি আলাদা এলোমেলো লেখা |

এলোমেলো লেখা বানানোর কমান্ড, দুবার চালান: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## ৪. ঠিকানা
Vercel > Settings > Domains-এ `tools.ninestarbd.com` যোগ করুন। Vercel যে CNAME দেখাবে, সেটি Cloudflare-এর DNS-এ বসান। Proxy বন্ধ রাখুন (**DNS only**); নইলে সবার IP এক দেখাবে আর ব্যবহারের সীমা ভুলভাবে কাজ করবে।

## ৫. অ্যাডমিন
সাইটে অ্যাকাউন্ট খুলে ইমেইল নিশ্চিত করুন, তারপর Supabase-এর SQL Editor-এ নিজের ইমেইল দিয়ে চালান:
```sql
insert into public.staff_members (user_id, role) select id, 'admin' from auth.users where email = 'আপনার@ইমেইল';
```
এরপর সাইটের Admin থেকে Rules, Templates ও Rate cards দেখে প্রকাশ করুন। দাম ঠিক থাকলে তবেই "মালিক এই মূল্য অনুমোদন করেছেন" ঘরে টিক দিন; টিক ছাড়া লাইভ সাইটে ক্যালকুলেটর হিসাব দেখায় না।
