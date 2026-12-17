"use client";
import { Suspense, useEffect } from "react";
import { AsyncPage, PageSkeleton } from "@/demo/async-page";
import Impl from "./impl";

export default function Page() {
  useEffect(() => { document.title = "Mijozlar" + " · ZIYO OS demo"; }, []);
  return <Suspense fallback={<PageSkeleton />}><AsyncPage page={Impl as never} /></Suspense>;
}
