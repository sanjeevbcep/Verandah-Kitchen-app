/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  experimental: {
    serverComponentsExternalPackages: ['bcryptjs', 'ws', 'qrcode', '@prisma/client'],
  },
};

export default nextConfig;
