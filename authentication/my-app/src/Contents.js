// ログインしていないと見られないコンテンツ
export const Contents = ({ user }) => {
  return (
    <div>
      <h2>ログイン中のコンテンツ</h2>
      <p>ようこそ、{user.email} さん。</p>
      <p>この表示はログインしている時だけ出ます。</p>
    </div>
  );
};
