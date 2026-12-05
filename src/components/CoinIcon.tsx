export default function CoinIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" role="img" aria-label="Koin KlinikCPNS">
      <defs>
        <linearGradient id="coin-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff2a8" />
          <stop offset=".5" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="#92400e" />
      <circle cx="24" cy="22" r="19" fill="url(#coin-gold)" stroke="#fde68a" strokeWidth="2" />
      <circle cx="24" cy="22" r="14.5" fill="none" stroke="#b45309" strokeOpacity=".65" strokeWidth="1.5" />
      <text x="24" y="29" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="21" fontWeight="900" fill="#78350f">K</text>
    </svg>
  );
}
