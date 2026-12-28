import { SearchIcon } from "lucide-react";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchForm({ folder, search }: { folder: string; search: string }) {
  return (
    <Form action="/" role="search" className="flex w-1/2 items-center gap-1">
      <input type="hidden" name="folder" value={folder} />
      <Input name="q" type="search" defaultValue={search} aria-label="Search this folder" placeholder="Search" className="h-11" />
      <Button type="submit" variant="ghost" aria-label="Search" className="size-11">
        <SearchIcon className="size-5" />
      </Button>
    </Form>
  );
}
