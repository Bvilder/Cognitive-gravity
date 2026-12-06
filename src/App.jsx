import React, { useState } from 'react';
import MeetPage from './pages/MeetPage.jsx';
import GalaxyHomePage from './pages/GalaxyHomePage.jsx';
import { isMet, meet } from './logic/memory.js';
import { resetSession } from './logic/session.js';
import { didJustLoginWithZhihu } from './logic/zhihuAuth.js';

// AI 陪伴 × 活星系（星系为主）
//  · 首次 -> 初识（伙伴打招呼、记住你）
//  · 之后 -> 星系主界面（中心你的星球 + 四个星灵节点，点星灵进入专属对话）
//  · 「退出」-> 清空本机数据，回到初识（给不同朋友轮流测试）
export default function App() {
  const [met, setMet] = useState(() => {
    // 知乎授权回调回来：直接完成初识，跳过序章，避免又看到登录按钮的死循环。
    if (didJustLoginWithZhihu()) {
      meet({ userName: '', companionName: '' });
      return true;
    }
    return isMet();
  });
  const [bootKey, setBootKey] = useState(0); // 退出后强制重挂载

  const handleExit = () => {
    resetSession();
    setMet(false);
    setBootKey((k) => k + 1);
  };

  if (!met) {
    return (
      <div key={bootKey} className="relative h-full w-full overflow-hidden">
        <MeetPage onDone={() => setMet(true)} />
      </div>
    );
  }

  return (
    <div key={bootKey} className="relative h-full w-full overflow-hidden">
      <GalaxyHomePage onExit={handleExit} />
    </div>
  );
}
