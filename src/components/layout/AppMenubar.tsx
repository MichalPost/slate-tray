import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from '@/components/ui/menubar'

export type AppMenuEntry =
  | { separator: true; label?: never }
  | {
      label: string
      shortcut?: string
      onClick?: () => void
      disabled?: boolean
      separator?: never
    }

export interface AppMenuGroup {
  label: string
  items: AppMenuEntry[]
}

export function AppMenubar({ menus }: { menus: AppMenuGroup[] }) {
  return (
    <Menubar className="border-none bg-transparent p-0 shadow-none">
      {menus.map((menu) => (
        <MenubarMenu key={menu.label}>
          <MenubarTrigger>{menu.label}</MenubarTrigger>
          <MenubarContent>
            {menu.items.map((item, idx) =>
              item.separator ? (
                <MenubarSeparator key={`${menu.label}-sep-${idx}`} />
              ) : (
                <MenubarItem
                  key={`${menu.label}-${item.label}-${idx}`}
                  disabled={item.disabled}
                  onClick={() => item.onClick?.()}
                >
                  <span>{item.label}</span>
                  {item.shortcut && <MenubarShortcut>{item.shortcut}</MenubarShortcut>}
                </MenubarItem>
              ),
            )}
          </MenubarContent>
        </MenubarMenu>
      ))}
    </Menubar>
  )
}
