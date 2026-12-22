# P1cks — 一期一会

一期一会の瞬間を記録する、カメラ好きのための写真ポートフォリオ＆共有アプリです。
アップロードした写真のExif（カメラ・F値・シャッタースピード・ISO・焦点距離）を自動で読み取り、ポラロイド風のキャプションで表示します。撮影データを集計して、自分の「撮影スタイル」を可視化できます。

## 主な機能

- **写真アップロードとExif自動抽出**：exifrでメタデータを読み取り、撮影情報を自動で登録します。iPhoneのHEIC形式もブラウザ側で変換して扱えます
- **ポラロイド風表示と石積み（Masonry）レイアウト**：フィードやPick一覧はポラロイド風に、検索ページとPick一覧は縦横比の違う写真を石積み状に並べます
- **撮影DNA**：焦点距離・ISO・F値の平均から「広角派」「夜景派」といったタグを自動で付けます
- **撮影データの分析タブ**：プロフィール内のタブで、月別投稿数の折れ線グラフ（Recharts）、撮影時間帯のヒートマップ、焦点距離・F値・ISO・カメラの分布を表示します
- **SNS機能**：フォロー、コメント、お気に入り（Pick）、通知、他ユーザーの公開プロフィール
- **ポートフォリオ編集**：投稿日・撮影日での並べ替え表示、公開／非公開の切り替え、一括削除
- **PWA対応**：ホーム画面に追加でき、オフライン時は専用ページを表示します
- **投稿枚数の上限**：無料プランは30枚まで（DB側のトリガーで上限をチェック）。Stripeのサブスクリプションによるアップグレードは、サーバー側の処理（Checkout / Webhook）のみ実装済みで、画面からの導線は現在外しています（動作確認もこれから）

## 技術スタック

| 分類 | 使用技術 |
|---|---|
| フロントエンド | Next.js 16（App Router / Server Actions）, React 19, TypeScript, Tailwind CSS v4 |
| 認証 | Clerk |
| データベース | Supabase（PostgreSQL） |
| 画像ストレージ | Cloudflare R2（S3互換API） |
| 決済 | Stripe（Checkout, Webhook） |
| その他 | exifr, heic2any, Recharts, lucide-react |

## 設計で工夫した点

- **秘密情報はすべて環境変数で管理**：Supabaseのservice roleキーやStripe・R2のキーはサーバー側だけで使い、ブラウザには公開しない構成にしています
- **位置情報を保存しない**：Exifを読み取るときにGPS情報は取得しない設定にして、撮影場所が他人に知られないようにしています
- **Stripe Webhookの署名を検証**：決済完了の通知が本物かどうかを確かめてからプランを更新します
- **ストレージの移行**：最初はSupabase Storageに画像を保存していましたが、配信コストを考えてCloudflare R2に移行しました。移行用のスクリプトを `scripts/migrate-to-r2.ts` に置いています
- **DBのマイグレーション管理**：スキーマの変更を `supabase/migrations/` に番号付きで残しています

## 開発の進め方

AIコーディングツール（Claude Code）を使って開発しました。機能の優先順位づけや実装方針を自分で決め、AIの出力をレビュー・修正しながら進めています。

## ローカルでの起動

Node.js 20.9以上と、Clerk・Supabase・Cloudflare R2・Stripeのアカウントが必要です。

```bash
npm install
cp .env.example .env.local   # コピー後、各サービスのキーを設定
npm run dev
```

http://localhost:3000 を開きます。

### 必要な環境変数

| サービス | 変数名 | 内容 |
|---|---|---|
| アプリ | `NEXT_PUBLIC_APP_URL` | アプリのURL（ローカルは `http://localhost:3000`） |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | 公開キー |
| Clerk | `CLERK_SECRET_KEY` | シークレットキー |
| Clerk | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | サインインページのパス（`/sign-in`） |
| Clerk | `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | サインイン後の移動先（`/profile`） |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL` | プロジェクトのURL |
| Supabase | `SUPABASE_SERVICE_ROLE_KEY` | service roleキー（サーバー側専用） |
| Cloudflare R2 | `R2_ACCESS_KEY_ID` | アクセスキーID |
| Cloudflare R2 | `R2_SECRET_ACCESS_KEY` | シークレットアクセスキー |
| Cloudflare R2 | `R2_ENDPOINT` | S3互換APIのエンドポイント |
| Cloudflare R2 | `R2_BUCKET_NAME` | バケット名 |
| Cloudflare R2 | `NEXT_PUBLIC_R2_PUBLIC_URL` | 画像配信用の公開URL |
| Stripe | `STRIPE_SECRET_KEY` | シークレットキー |
| Stripe | `STRIPE_WEBHOOK_SECRET` | Webhookの署名シークレット |
| Stripe | `STRIPE_PRICE_ID` | Proプランの価格ID |

## 今後やりたいこと

- Stripe決済の画面からの導線の再整備と、テストモードでの動作確認
- 写真の説明文（description）の編集UI
- SNSシェア用のOGP画像
