import { ConnectButton } from '@rainbow-me/rainbowkit';

type Props = {
  heading: string;
  subheading: string;
};

export function Header({ heading, subheading }: Props) {
  return (
    <header className="header">
      <div className="header-top">
        <div>
          <p className="eyebrow">Encrypted voting</p>
          <h1 className="page-title">{heading}</h1>
          <p className="page-subtitle">{subheading}</p>
        </div>
        <ConnectButton />
      </div>
    </header>
  );
}
