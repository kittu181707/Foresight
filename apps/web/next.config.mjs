const api = process.env.FORESIGHT_API || "http://127.0.0.1:8173";
export default {
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
};
