<script>
import PaginationLinks from '~/vue_shared/components/pagination_links.vue';
import { getParameterByName } from '~/lib/utils/url_utility';
import eventHub from '../event_hub';

export default {
  components: {
    PaginationLinks,
  },
  props: {
    directoryLayout: {
      type: Boolean,
      required: false,
      default: false,
    },
    groups: {
      type: Array,
      required: true,
    },
    pageInfo: {
      type: Object,
      required: true,
    },
    searchEmpty: {
      type: Boolean,
      required: true,
    },
    searchEmptyMessage: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      required: false,
      default: '',
    },
  },
  methods: {
    change(page) {
      const filterGroupsBy = getParameterByName('filter');
      const sortBy = getParameterByName('sort');
      const archived = getParameterByName('archived');
      eventHub.$emit(`${this.action}fetchPage`, { page, filterGroupsBy, sortBy, archived });
    },
  },
};
</script>

<template>
  <div class="groups-list-tree-container qa-groups-list-tree-container">
    <div v-if="searchEmpty" class="has-no-search-results">{{ searchEmptyMessage }}</div>
    <template v-else>
      <div v-if="directoryLayout" class="gz-group-table-head" aria-hidden="true">
        <span>群组 / 层级</span><span>项目</span><span>子群组</span><span>成员</span><span>可见性</span><span>操作</span>
      </div>
      <group-folder :groups="groups" :action="action" :directory-layout="directoryLayout" />
      <pagination-links
        :change="change"
        :page-info="pageInfo"
        class="d-flex justify-content-center gl-mt-3"
      />
    </template>
  </div>
</template>
