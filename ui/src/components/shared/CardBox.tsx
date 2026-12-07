import React from "react";
import { Card } from "../ui/card";

interface MyAppProps {
  children: React.ReactNode;
  className?: string;
}
const CardBox: React.FC<MyAppProps> = ({ children, className = "" }) => {
  // p-0 → kartu berisi tabel (padding diatur sendiri); selain itu rapat di mobile, lega di sm+.
  const pad = /(^|\s)p-0(\s|$)/.test(className) ? "gap-0" : "p-4 sm:p-6";
  return (
    <Card className={`card no-inset no-ring ${pad} ${className} shadow-none border border-ld rounded-lg w-full`}>
      {children}
    </Card>
  );
};
export default CardBox;
