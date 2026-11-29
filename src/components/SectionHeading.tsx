interface SectionHeadingProps {
  id?: string;
  line1: string;
  line2: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function SectionHeading({
  id,
  line1,
  line2,
  tone = 'light',
  className = '',
}: SectionHeadingProps) {
  const isDark = tone === 'dark';

  return (
    <div className={`mb-[56px] text-left ${className}`.trim()}>
      <h2
        id={id}
        className="font-display text-[clamp(36px,3.8vw,52px)] font-medium leading-[1.08] tracking-[-0.02em]"
      >
        <span
          className={`${isDark ? 'text-[#FBF7F4]' : 'text-[#2A1A24]'} md:block`}
        >
          {line1}
        </span>{' '}
        <span
          className={`${isDark ? 'text-[#E3CFDA]' : 'text-[#8A7480]'} md:block`}
        >
          {line2}
        </span>
      </h2>
    </div>
  );
}
