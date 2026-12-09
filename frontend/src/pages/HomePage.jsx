import React, { useEffect, useState } from "react";
import { useChatStore } from "../store/useChatStore";
import Sidebar from "../components/Sidebar";
import NoChatSelected from "../components/NoChatSelected";
import ChatContainer from "../components/ChatContainer";
import NewsSidebar from "../components/NewsSidebar";
import { useAuthStore } from "../store/useAuthStore";

const HomePage = () => {
  const { selectedUser,subscribeToWatchParty,unsubscribeFromWatchParty,subscribeToUnread,unsubscribeFromUnread  } = useChatStore();

  const {socket} = useAuthStore()

  const [isSidebarCollapsed,setIsSidebarCollapsed] =useState(false)

  useEffect(()=>{
    if(!socket)return 
    subscribeToWatchParty()
    subscribeToUnread()
    return()=>{unsubscribeFromWatchParty();unsubscribeFromUnread()}
  },[socket,subscribeToWatchParty,unsubscribeFromWatchParty,subscribeToUnread,unsubscribeFromUnread ])

  return (
    <div className="h-screen bg-base-200 pt-16 overflow-hidden">
      <div className="w-full h-full">
        <div className="bg-base-100 w-full h-full overflow-hidden">
          <div className="flex h-full">
           {/* Pass teh state as props to the sidebar  */}
           {/* Lft side bar hidden on mobile when a chat is open */}
           <div className={`${selectedUser ? 'hidden' : 'flex'} lg:flex`}>
            <Sidebar isCollapsed={isSidebarCollapsed}
            toggleCollapse={()=>setIsSidebarCollapsed(!isSidebarCollapsed)}
            />
            </div>
            {/* This middle section will automatically grow when the sidebar shrinks */}
           
           <div className={`${selectedUser ? 'flex' : 'hidden'} lg:flex flex-1 flex-col min-w-0`}>
            {!selectedUser ? <NoChatSelected /> : <ChatContainer />}
           </div>
           <NewsSidebar />
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
