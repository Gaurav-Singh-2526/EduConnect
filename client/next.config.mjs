/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const apiUrl = (
      process.env.API_URL?.trim() ||
      process.env.SOCKET_URL?.trim() ||
      "http://localhost:4000"
    ).replace(/\/+$/, "");

    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
