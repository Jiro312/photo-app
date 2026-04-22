import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "利用規約",
  description: "Ichigo Ichie の利用規約",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="mb-2 text-2xl font-bold text-[#f0ece8]">利用規約</h1>
      <p className="mb-10 text-xs text-[#5c5852]">最終更新：2026年4月22日</p>

      <div className="space-y-8 text-sm leading-7 text-[#b8b3ab]">
        <Section title="第1条（適用）">
          本利用規約（以下「本規約」）は、Ichigo Ichie（以下「本サービス」）の利用に関する条件を定めるものです。
          ユーザーは本規約に同意した上で本サービスを利用するものとします。
        </Section>

        <Section title="第2条（利用条件）">
          本サービスは13歳以上の方がご利用いただけます。
          アカウント登録にはClerkによる認証が必要です。
          登録情報は正確かつ最新の情報を提供してください。
        </Section>

        <Section title="第3条（禁止事項）">
          <p>ユーザーは以下の行為を行ってはなりません。</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-[#a8a39b]">
            <li>他者の著作権・肖像権・プライバシーを侵害するコンテンツの投稿</li>
            <li>わいせつ・暴力的・差別的なコンテンツの投稿</li>
            <li>本サービスへの不正アクセスや過度な負荷をかける行為</li>
            <li>虚偽の情報を登録・投稿する行為</li>
            <li>商業目的での無断利用（スパムを含む）</li>
            <li>法令または公序良俗に違反する行為</li>
          </ul>
        </Section>

        <Section title="第4条（コンテンツの権利）">
          ユーザーが投稿した写真・テキスト等のコンテンツの著作権はユーザーに帰属します。
          ただし、本サービスの運営・改善に必要な範囲でコンテンツを利用する権利を、
          ユーザーは運営者に対して無償かつ非独占的に許諾するものとします。
        </Section>

        <Section title="第5条（免責事項）">
          本サービスは現状有姿で提供されます。運営者はサービスの継続性・正確性・完全性について保証しません。
          ユーザーが本サービスを利用することによって生じた損害について、
          運営者は一切の責任を負いません（故意・重過失の場合を除く）。
        </Section>

        <Section title="第6条（サービスの変更・停止）">
          運営者は、ユーザーへの事前通知なしに本サービスの内容を変更、または提供を停止することがあります。
          これによりユーザーに生じた損害について、運営者は責任を負いません。
        </Section>

        <Section title="第7条（準拠法・管轄）">
          本規約は日本法に準拠します。本サービスに関する紛争については、
          運営者の所在地を管轄する裁判所を専属的合意管轄とします。
        </Section>

        <Section title="第8条（お問い合わせ）">
          本規約に関するお問い合わせは、サービス内のお問い合わせ窓口までご連絡ください。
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
