const path = require("path");
const webpack = require("webpack");
const CopyPlugin = require("copy-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const dotenv = require("dotenv");

dotenv.config();

module.exports = (env, argv) => ({
  entry: {
    background: "./src/background.ts",
    content: "./src/content.ts",
    popup: ["./src/popup.ts", "./src/popup.css"],
  },
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].js",
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: "ts-loader",
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, "css-loader", "postcss-loader"],
      },
    ],
  },
  resolve: {
    extensions: [".ts", ".js"],
    fallback: {
      stream: false,
      crypto: false,
      buffer: false,
      util: false,
      url: false,
      querystring: false,
    },
  },
  plugins: [
    new webpack.DefinePlugin({
      "process.env.SERVER_URL": JSON.stringify(
        process.env.SERVER_URL || "http://localhost:3001"
      ),
    }),
    new MiniCssExtractPlugin({ filename: "[name].css" }),
    new CopyPlugin({
      patterns: [{ from: "public", to: "." }],
    }),
  ],
  devtool: argv.mode === "development" ? "inline-source-map" : false,
});
