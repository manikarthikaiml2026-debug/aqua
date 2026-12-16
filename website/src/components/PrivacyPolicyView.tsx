interface PrivacyPolicyViewProps {
  onBack: () => void;
}

export function PrivacyPolicyView({ onBack }: PrivacyPolicyViewProps) {
  return (
    <div className="card stack" style={{ maxWidth: 820, margin: '0 auto', lineHeight: 1.65 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, color: 'var(--primary)' }}>
            Privacy Policy — MK Aqua
          </h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
            Effective Date: December 16, 2026
          </div>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back to Live Rates
        </button>
      </div>

      <p style={{ margin: 0, fontSize: 14.5 }}>
        MK Aqua (&quot;we&quot;, &quot;our&quot;, or &quot;the app&quot;) provides daily prawn and
        shrimp count prices, trend charts, an aquaculture calculator, and direct buyer contact
        information for farmers across mobile (<code>com.aquaprice.app</code>) and web (
        <code>https://aqua-sigma-rouge.vercel.app</code>).
      </p>

      <div>
        <h3 style={{ margin: '6px 0', fontSize: 16, color: 'var(--primary-dark)' }}>
          1. Information We Collect
        </h3>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--text)' }}>
          <li>
            <strong>No Farmer Account Required:</strong> Farmers and visitors can browse all live
            price charts, analytics, the FCR calculator, and buyer contact details without signing
            up or providing personal details.
          </li>
          <li>
            <strong>Interaction Analytics:</strong> When a user taps <em>Sell Harvest</em>,{' '}
            <em>Call</em>, or <em>WhatsApp</em>, the app logs an anonymous event count (action
            type, category, buyer reference, and optional count) to help understand marketplace
            activity. These events are not linked to any farmer identity.
          </li>
          <li>
            <strong>Administrator Sign-In:</strong> Authorized administrators sign in with an admin
            email and password solely to update rates, categories, and buyers.
          </li>
          <li>
            <strong>Local Preferences &amp; Cache:</strong> Your chosen language (English, Kannada,
            or Telugu) and recent rate snapshots are stored locally on your device for faster
            offline viewing.
          </li>
        </ul>
      </div>

      <div>
        <h3 style={{ margin: '6px 0', fontSize: 16, color: 'var(--primary-dark)' }}>
          2. Third-Party Actions &amp; Services
        </h3>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
          <li>
            <strong>Phone &amp; WhatsApp Links:</strong> Tapping <em>Call</em> opens your
            device&apos;s phone dialer (<code>tel:</code>), and tapping <em>WhatsApp</em> opens
            WhatsApp (<code>wa.me</code>) directly with your selected buyer. Any call or chat
            occurs outside MK Aqua under your carrier&apos;s or WhatsApp&apos;s privacy terms.
          </li>
          <li>
            <strong>Hosting &amp; Database:</strong> API requests are transmitted over HTTPS
            encryption and hosted using Vercel and MongoDB Atlas.
          </li>
          <li>
            <strong>No Advertisements:</strong> MK Aqua does not display third-party ads or use
            advertising tracking SDKs.
          </li>
        </ul>
      </div>

      <div>
        <h3 style={{ margin: '6px 0', fontSize: 16, color: 'var(--primary-dark)' }}>
          3. Data Security &amp; Retention
        </h3>
        <p style={{ margin: 0, fontSize: 14 }}>
          All network communication between the MK Aqua app/website and our backend runs over HTTPS
          (TLS encryption in transit). We do not sell, rent, or trade user data to third parties.
        </p>
      </div>

      <div>
        <h3 style={{ margin: '6px 0', fontSize: 16, color: 'var(--primary-dark)' }}>
          4. Children&apos;s Privacy
        </h3>
        <p style={{ margin: 0, fontSize: 14 }}>
          MK Aqua is a commercial agriculture and aquaculture market utility intended for users
          aged 18 and older and is not directed to children under 13.
        </p>
      </div>

      <div>
        <h3 style={{ margin: '6px 0', fontSize: 16, color: 'var(--primary-dark)' }}>
          5. Contact Us
        </h3>
        <p style={{ margin: 0, fontSize: 14 }}>
          For any privacy questions or requests, contact us at{' '}
          <a href="mailto:manikarthikaiml2026@gmail.com" style={{ color: 'var(--accent)', fontWeight: 700 }}>
            manikarthikaiml2026@gmail.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}
