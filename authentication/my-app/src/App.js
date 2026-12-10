import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { fireAuth } from "./firebase";
import { LoginForm } from "./components/LoginForm";
import { Contents } from "./Contents";
import "./App.css";

const App = () => {
  const [loginUser, setLoginUser] = useState(fireAuth.currentUser);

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
      {}
      {loginUser ? <Contents user={loginUser} /> : <p>ログインしていません。</p>}
    </div>
  );
};

export default App;
