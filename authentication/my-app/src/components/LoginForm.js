import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { fireAuth } from "../firebase";

// 認証（Web）章の課題: Google 認証ではなく「メール/パスワード」認証。
// Firebase がアカウントを管理するので、新規ユーザー作成（サインアップ）も必要。
export const LoginForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  /**
   * 新規ユーザー作成（メール/パスワード）
   */
  const signUpWithEmail = () => {
    createUserWithEmailAndPassword(fireAuth, email, password)
      .then((res) => {
        alert("アカウントを作成しました: " + res.user.email);
      })
      .catch((err) => {
        alert(err.message);
      });
  };

  /**
   * メール/パスワードでログインする
   */
  const signInWithEmail = () => {
    signInWithEmailAndPassword(fireAuth, email, password)
      .then((res) => {
        alert("ログインユーザー: " + res.user.email);
      })
      .catch((err) => {
        alert(err.message);
      });
  };

  /**
   * ログアウトする
   */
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
