import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description: "P1cks のプライバシーポリシー",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="mb-2 text-2xl font-bold text-[#f0ece8]">プライバシーポリシー</h1>
      <p className="mb-10 text-xs text-[#5c5852]">最終更新：2026年12月22日</p>

      <div className="space-y-8 text-sm leading-7 text-[#b8b3ab]">
        <Section title="1. 収集する情報">
          <p>本サービスは以下の情報を収集します。</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>
              <span className="font-medium text-[#ccc8c0]">認証情報</span>
              ：メールアドレス、氏名（Clerk 経由で収集・管理）
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">プロフィール情報</span>
              ：表示名、ユーザーID、自己紹介文、使用機材、アバター画像
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">写真データ</span>
              ：アップロードされた画像ファイル
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">交流機能の情報</span>
              ：コメント、フォロー、Pick（お気に入り）、通知の履歴
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">EXIFメタデータ</span>
              ：撮影日時・カメラ機種・焦点距離・露出値（F値・シャッタースピード・ISO）。
              <span className="text-[#d4b16a]">GPS位置情報は取得しません</span>
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">アクセスログ</span>
              ：IPアドレス、ブラウザ情報など（ホスティングに利用するVercelで記録される可能性があります）
            </li>
          </ul>
        </Section>

        <Section title="2. 情報の利用目的">
          <ul className="list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>アカウントの認証・管理</li>
            <li>写真ポートフォリオの表示・共有機能の提供</li>
            <li>撮影DNA・分析機能の提供</li>
            <li>サービスの改善・不正利用の防止</li>
          </ul>
        </Section>

        <Section title="3. 位置情報について">
          本サービスは、写真に含まれるGPS情報を取得・保存しません。
        </Section>

        <Section title="4. 第三者サービスへの提供">
          <p>本サービスは以下の第三者サービスを利用しており、それぞれのプライバシーポリシーが適用されます。</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>
              <span className="font-medium text-[#ccc8c0]">Clerk</span>
              ：認証・ユーザー管理（
              <a href="https://clerk.com/privacy" target="_blank" rel="noopener noreferrer" className="text-[#d4b16a] underline underline-offset-2">
                プライバシーポリシー
              </a>
              ）
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">Supabase</span>
              ：データベース（ユーザー情報・写真メタデータ・交流機能の情報の管理）（
              <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer" className="text-[#d4b16a] underline underline-offset-2">
                プライバシーポリシー
              </a>
              ）
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">Cloudflare R2</span>
              ：画像ファイルの保存・配信（
              <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer" className="text-[#d4b16a] underline underline-offset-2">
                プライバシーポリシー
              </a>
              ）
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">Vercel</span>
              ：ホスティング（アクセスログが記録される可能性があります）（
              <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer" className="text-[#d4b16a] underline underline-offset-2">
                プライバシーポリシー
              </a>
              ）
            </li>
          </ul>
          <p className="mt-3">
            運営者は収集した個人情報を、上記以外の第三者に販売・提供しません。
            ただし法令に基づく開示要求がある場合を除きます。
          </p>
        </Section>

        <Section title="5. データの保存・管理">
          <p>収集した情報は以下のように保管されます。</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>
              <span className="font-medium text-[#ccc8c0]">ユーザー情報・写真メタデータ・交流機能の情報</span>
              ：Supabase（日本・東京リージョン）のデータベースに保存
            </li>
            <li>
              <span className="font-medium text-[#ccc8c0]">画像ファイル・アバター画像</span>
              ：Cloudflare R2（Cloudflareのグローバルネットワーク）に保存・配信
            </li>
          </ul>
          <p className="mt-3">
            アカウントの削除をご依頼いただいた場合、登録情報および投稿データを削除します
            （Clerk上の認証情報はClerkのデータ保持ポリシーに従います）。
          </p>
        </Section>

        <Section title="6. Cookie・ブラウザ内のキャッシュ">
          本サービスはセッション維持のためにCookieを使用します。
          ブラウザの設定でCookieを無効にすると、一部機能が利用できなくなる場合があります。
          また、表示の高速化とオフライン表示のため、閲覧したページや画像をブラウザ内にキャッシュします。
        </Section>

        <Section title="7. ユーザーの権利">
          <ul className="list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>保有する個人情報の開示・訂正・削除を請求できます</li>
            <li>投稿した写真はプロフィールページからいつでも削除できます</li>
            <li>アカウントの削除をご希望の場合は、「9. お問い合わせ」の連絡先までご依頼ください</li>
          </ul>
        </Section>

        <Section title="8. ポリシーの変更">
          本ポリシーは必要に応じて更新されることがあります。
          重要な変更がある場合は、このページで告知します。
          変更後も継続して本サービスを利用した場合、変更後のポリシーに同意したものとみなします。
        </Section>

        <Section title="9. お問い合わせ">
          <p className="mb-4 text-gray-600">
            個人情報の取り扱いに関するお問い合わせは、公式Instagramまでご連絡ください。
          </p>
          
          {/* シックな黒のInstagramリンクボタン */}
          <a 
            href="https://www.instagram.com/p1cks.app" 
            target="_blank" 
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 bg-background text-white text-sm font-medium rounded-full shadow-sm hover:bg-gray-800 transition-colors"
          >
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              width="18" height="18" 
              viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            >
              <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
              <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
              <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
            </svg>
            Instagramで問い合わせる
          </a>
        </Section>      
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-[#ece8e1]">{title}</h2>
      <div className="text-[#b8b3ab]">{children}</div>
    </section>
  );
}
