import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { fireAuth } from "./firebase";
import { LoginForm } from "./components/LoginForm";
import { Contents } from "./Contents";
import "./App.css";

const App = () => {
  // state としてログイン状態を管理する。ログインしていないときは null になる。
  const [loginUser, setLoginUser] = useState(fireAuth.currentUser);

  // ログイン状態を監視して、state をリアルタイムで更新する
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(fireAuth, (user) => {
      setLoginUser(user);
    });
    return unsubscribe;
  }, []);

  return (
    <div className="App">
      <h1>メール/パスワード認証</h1>
      <LoginForm />
      {/* ログインしていないと見られないコンテンツは、loginUser が null の場合表示しない */}
      {loginUser ? <Contents user={loginUser} /> : <p>ログインしていません。</p>}
    </div>
  );
};

export default App;
