import {redirect} from "next/navigation";

// Keep old bookmarks working without accepting a reference or exposing it in the destination.
export default function RetiredTrackingPage(){
  redirect("/account/teacher");
}
