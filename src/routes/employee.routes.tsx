import { Route } from "react-router-dom";
import { layout, RouteContext } from "./_helpers";
import MyTime from "@/pages/hr/employee/MyTime";
import MyLeave from "@/pages/hr/employee/MyLeave";
import MyPerformance from "@/pages/hr/employee/MyPerformance";
import MyPayslips from "@/pages/hr/employee/MyPayslips";
import MyProfile from "@/pages/hr/employee/MyProfile";
import MyRequisitions from "@/pages/hr/employee/MyRequisitions";
import MyTeam from "@/pages/hr/employee/MyTeam";
import MyDepartment from "@/pages/hr/employee/MyDepartment";
import MyDisputes from "@/pages/hr/employee/MyDisputes";
import MyLearning from "@/pages/hr/employee/MyLearning";
import TeamDisputes from "@/pages/hr/employee/TeamDisputes";
import MyPolicies from "@/pages/hr/employee/MyPolicies";
import MyAuditRequests from "@/pages/hr/employee/MyAuditRequests";
import MyBoardPackRequests from "@/pages/hr/employee/MyBoardPackRequests";
import MyServiceDesk from "@/pages/hr/employee/MyServiceDesk";
import MyEvents from "@/pages/hr/employee/MyEvents";
import EmployeeOnboarding from "@/pages/EmployeeOnboarding";
import MyCases from "@/pages/hr/employee/MyCases";
import MyNotice from "@/pages/hr/employee/MyNotice";
import MyAnnouncements from "@/pages/hr/employee/MyAnnouncements";
import MyFinance from "@/pages/hr/employee/MyFinance";
import { isHeadOfDepartment } from "@/lib/hr/hierarchy";

/** Self-service routes available only to employee. */
export const employeeRoutes = ({
  isAdmin,
  hierarchyRole,
  actsAsHod,
}: RouteContext) => {
  if (isAdmin) return [];
  const routes = [
    <Route
      key="my-profile"
      path="/my/profile"
      element={layout(<MyProfile />)}
    />,
    <Route key="my-time" path="/my/time" element={layout(<MyTime />)} />,
    <Route key="my-case" path="/my/cases" element={layout(<MyCases />)} />,
    <Route key="my-leave" path="/my/leave" element={layout(<MyLeave />)} />,
    <Route
      key="my-perf"
      path="/my/performance"
      element={layout(<MyPerformance />)}
    />,
    <Route key="my-pay" path="/my/payslips" element={layout(<MyPayslips />)} />,
    <Route
      key="my-req"
      path="/my/requisitions"
      element={layout(<MyRequisitions />)}
    />,
    <Route
      key="my-disputes"
      path="/my/disputes"
      element={layout(<MyDisputes />)}
    />,
    <Route
      key="my-policies"
      path="/my/policies"
      element={layout(<MyPolicies />)}
    />,
    <Route
      key="my-audit-requests"
      path="/my/audit-requests"
      element={layout(<MyAuditRequests />)}
    />,
    <Route
      key="my-board-pack-requests"
      path="/my/board-pack-requests"
      element={layout(<MyBoardPackRequests />)}
    />,
    <Route
      key="my-service-desk"
      path="/my/service-desk"
      element={layout(<MyServiceDesk />)}
    />,
    <Route key="my-events" path="/my/events" element={layout(<MyEvents />)} />,
    <Route
      key="my-finance"
      path="/my/finance"
      element={layout(<MyFinance />)}
    />,
    <Route
      key="my-learning"
      path="/my/learning"
      element={layout(<MyLearning />)}
    />,
    <Route
      key="my-notices"
      path="/my/notices"
      element={layout(<MyNotice />)}
    />,
    <Route
      key="my-announcements"
      path="/my/announcements"
      element={layout(<MyAnnouncements />)}
    />,

    // Onboarding is no longer a gate — it's a dedicated page employees
    // are nudged toward via the in-app reminder/popup.
    <Route
      key="onboarding"
      path="/onboarding"
      element={<EmployeeOnboarding />}
    />,
  ];

  if (hierarchyRole === "manager") {
    routes.push(
      <Route key="my-team" path="/my/team" element={layout(<MyTeam />)} />,
    );
  }

  // Managers AND HoDs: an HoD is the assigned manager for anyone who
  // reports straight to them, so those cases land here.
  if (hierarchyRole === "manager" || hierarchyRole === "head_of_department") {
    routes.push(
      <Route
        key="team-disputes"
        path="/my/team-disputes"
        element={layout(<TeamDisputes />)}
      />,
    );
  }

  // A Manager acting as Head of Department gets the department view too.
  if (isHeadOfDepartment({ hierarchyRole, actsAsHod })) {
    routes.push(
      <Route
        key="my-department"
        path="/my/department"
        element={layout(<MyDepartment />)}
      />,
    );
  }

  return routes;
};
