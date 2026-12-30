// Only until every screen is rebuilt (Task 16 takes this file away): today's
// screens go on saying nav.push("guide", { id }) and nav.openTab("match"), and
// this says it to open.js.
import { useContext, useMemo } from "react";
import { CommonActions, NavigationContext, NavigationRouteContext, StackActions } from "@react-navigation/native";
import { open } from "./open";

// The old names of the pages, and what opens them now.
const opens = {
  guide: ({ id }) => open.guide(id),
  contractor: ({ uid }) => open.contractor(uid),
  tour: () => open.tour(),
  help: () => open.help(),
  how: ({ section }) => open.how(section),
  pros: () => open.forContractors(),
  review: () => open.howWeReview(),
  about: () => open.about(),
  privacy: () => open.privacy(),
  terms: () => open.terms(),
  assistant: () => open.ask(),
  login: () => open.logIn(),
  register: () => open.createAccount(),
  writeReview: ({ jobId }) => open.writeReview(jobId),
  contact: () => open.contact(),
};

// Of these pages one takes another's place, or is gone back to.
const names = { guide: "Guide", login: "LogIn", register: "CreateAccount" };

const page = (name, params) => ({ name, params });
const tabs = {
  home: () => open.tab("HomeTab"),
  guides: ({ service }) => open.tab("GuidesTab", service ? page("GuideType", { service }) : undefined),
  checklists: ({ service }) => open.tab("ChecklistsTab", service ? page("Checklist", { service }) : undefined),
  match: ({ service }) => open.request(service),
  account({ tab, jobId }) {
    const part = { requests: "Requests", reviews: "Reviews", profile: "Profile" }[tab];
    open.tab("AccountTab", part ? page(part, { jobId }) : undefined);
  },
};

// `setParams`, `replace` and the two ways back are meant for the page that
// calls them, not for the one in front: a page stays alive under others now,
// and its timers and answers from the network come when they come. An action
// says so with `source`, which the library heeds only beside a `target`.
export function useOldNav() {
  const navigation = useContext(NavigationContext);
  const key = useContext(NavigationRouteContext)?.key;
  return useMemo(() => {
    const own = (action) => navigation.dispatch({ ...action, source: key, target: navigation.getState().key });
    return {
      push: (name, params = {}) => opens[name](params),
      replace: (name, params) => own(StackActions.replace(names[name], params)),
      setParams: (params) => own(CommonActions.setParams(params)),
      back() {
        const { routes, index } = navigation.getState();
        const place = routes.findIndex((route) => route.key === key);
        const parent = navigation.getParent();
        if (place > 0) own(StackActions.pop());
        else if (place === 0 && parent?.getState().routes.at(-1).name === "Sheet" && parent.isFocused()) {
          // The sheet's first page: with it the sheet closes, unless the
          // person is on another page over it by now, who goes on there. (It
          // has to be this page's own sheet: a page that is gone is still told
          // its old stack, and another sheet may be open by then.)
          if (index === 0) open.close();
          else own(CommonActions.reset({ index: index - 1, routes: routes.slice(1) }));
        }
      },
      // Back to the page named, or to the first one.
      backTo(name) {
        const { routes } = navigation.getState();
        const place = routes.findIndex((route) => route.key === key);
        const wanted = Math.max(0, routes.slice(0, place).findLastIndex((route) => route.name === names[name]));
        if (wanted < place) own(StackActions.pop(place - wanted));
      },
      openTab: (name, params = {}) => tabs[name](params),
    };
  }, [navigation, key]);
}
