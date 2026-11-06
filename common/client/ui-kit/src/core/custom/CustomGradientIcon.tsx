import React from 'react';

import CustomIconWrapper, {
  iconSizeMap,
  type CustomIconProps,
} from './CustomIcon.tsx';

type GradientIconProps = {
  from: string;
  to: string;
  deg: number;
  size?: CustomIconProps['size'];
  icon: CustomIconProps['icon'];
};

const CustomGradientIcon: React.FC<GradientIconProps> = ({
  from,
  to,
  deg,
  size = 'md',
  icon,
}) => {
  const iconSize = iconSizeMap[size];
  const id = crypto.randomUUID();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={iconSize}
      height={iconSize}
      viewBox="0 0 24 24"
    >
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${deg})`}>
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      </defs>
      <CustomIconWrapper icon={icon} fill={`url(#${id})`} />
    </svg>
  );
};

export default CustomGradientIcon;
