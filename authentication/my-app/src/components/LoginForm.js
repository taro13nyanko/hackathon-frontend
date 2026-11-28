import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { fireAuth } from "../firebase";

export const LoginForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const signUpWithEmail = () => {
    createUserWithEmailAndPassword(fireAuth, email, password)
      .then((res) => {
        alert("アカウントを作成しました: " + res.user.email);
      })
      .catch((err) => {
        alert(err.message);
      });
  };

  const signInWithEmail = () => {
    signInWithEmailAndPassword(fireAuth, email, password)
      .then((res) => {
        alert("ログインユーザー: " + res.user.email);
      })
      .catch((err) => {
        alert(err.message);
      });
  };

  const signOutWithEmail = () => {
    signOut(fireAuth)
      .then(() => {
        alert("ログアウトしました");
      })
      .catch((err) => {
        alert(err);
      });
  };

  return (
    <div>
      <div>
        <label>
          メールアドレス
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      </div>
      <div>
        <label>
          パスワード
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      </div>
      <button onClick={signInWithEmail}>ログイン</button>
      <button onClick={signUpWithEmail}>新規ユーザー作成</button>
      <button onClick={signOutWithEmail}>ログアウト</button>
    </div>
  );
};
